import { useCallback, useEffect, useRef, useState } from 'react';
import { Header } from './components/Header';
import { LeftSidebar } from './components/LeftSidebar';
import { RightSidebar } from './components/RightSidebar';
import { SettingsModal } from './components/SettingsModal';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import {
  loadApiSettings,
  saveApiSettings,
} from './config/apiConfig';
import { sanitizeFilename, triggerDownload } from './services/exporters';
import { generate3DOnCloud } from './services/gradioClient';
import {
  SAMPLE_MODELS,
  buildSampleGeneratedModel,
  dataUrlToFile,
  renderSamplePreviewDataUrl,
} from './services/sampleModels';
import type {
  ApiSettings,
  CloudGenerationError,
  CloudProviderId,
  GeneratedModel,
  GenerationSettings,
  MeshStats,
  QueueStatus,
} from './types';

const INITIAL_SETTINGS: GenerationSettings = {
  quality: 'standard',
  enablePBR: true,
  removeBackground: true,
  polycount: 35000,
  seed: 42,
};

const IDLE_STATUS: QueueStatus = {
  stage: 'idle',
  progress: 0,
  message: 'Ready',
};

const FALLBACK_ORDER: CloudProviderId[] = ['trellis', 'instantmesh', 'triposg', 'triposr'];

export default function App() {
  const viewportRef = useRef<Viewport3DHandle | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const [apiSettings, setApiSettings] = useState<ApiSettings>(() => loadApiSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<'input' | 'viewport' | 'export'>('viewport');

  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [imageDimensions, setImageDimensions] = useState<{ w: number; h: number } | null>(null);

  const [settings, setSettings] = useState<GenerationSettings>(INITIAL_SETTINGS);
  const [queueStatus, setQueueStatus] = useState<QueueStatus>(IDLE_STATUS);
  const [error, setError] = useState<CloudGenerationError | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const [history, setHistory] = useState<GeneratedModel[]>([]);
  const [activeModel, setActiveModel] = useState<GeneratedModel | null>(null);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2800);
  }, []);

  // Clean up object URL for preview image on change
  useEffect(() => {
    return () => {
      if (imagePreviewUrl && imagePreviewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreviewUrl);
      }
    };
  }, [imagePreviewUrl]);

  const handleSelectFile = useCallback((file: File) => {
    setError(null);
    setImageFile(file);
    const url = URL.createObjectURL(file);
    setImagePreviewUrl(url);
    const img = new Image();
    img.onload = () => setImageDimensions({ w: img.naturalWidth, h: img.naturalHeight });
    img.src = url;
  }, []);

  const handleSelectSampleImage = useCallback(
    async (sampleId: 'drone' | 'vase' | 'helmet') => {
      const def = SAMPLE_MODELS.find((s) => s.id === sampleId) ?? SAMPLE_MODELS[0];
      const dataUrl = renderSamplePreviewDataUrl(def.id, 512);
      const file = await dataUrlToFile(dataUrl, `${def.id}-reference.png`);
      setError(null);
      setImageFile(file);
      setImagePreviewUrl(dataUrl);
      setImageDimensions({ w: 512, h: 512 });
    },
    []
  );

  const handleClearImage = useCallback(() => {
    setImageFile(null);
    setImagePreviewUrl(null);
    setImageDimensions(null);
    setError(null);
  }, []);

  const handleChangeSettings = useCallback((next: Partial<GenerationSettings>) => {
    setSettings((prev) => ({ ...prev, ...next }));
  }, []);

  const handleSaveApiSettings = useCallback(
    (next: ApiSettings) => {
      setApiSettings(next);
      saveApiSettings(next);
      setError(null);
      showToast(`Switched backend to ${next.activeProvider.toUpperCase()}`);
    },
    [showToast]
  );

  const handleSwitchFallbackEndpoint = useCallback(() => {
    const idx = FALLBACK_ORDER.indexOf(apiSettings.activeProvider);
    const nextProvider = FALLBACK_ORDER[(idx + 1) % FALLBACK_ORDER.length];
    const next = { ...apiSettings, activeProvider: nextProvider };
    handleSaveApiSettings(next);
  }, [apiSettings, handleSaveApiSettings]);

  const handleLoadSampleModel = useCallback(
    async (sampleId: 'drone' | 'vase' | 'helmet') => {
      try {
        setError(null);
        setQueueStatus({
          stage: 'finalizing',
          progress: 90,
          message: 'Finalizing GLB',
          detail: 'Preparing sample textured PBR asset…',
        });
        const sample = await buildSampleGeneratedModel(sampleId, settings);
        setHistory((prev) => [sample, ...prev]);
        setActiveModel(sample);
        setMobileTab('viewport');
        setQueueStatus({
          stage: 'done',
          progress: 100,
          message: 'Sample Ready',
          detail: `${sample.name} loaded (.GLB + .OBJ ready to export)`,
        });
        showToast(`Loaded sample PBR model: ${sample.name}`);
      } catch (err) {
        setQueueStatus(IDLE_STATUS);
        showToast(`Failed to load sample: ${err instanceof Error ? err.message : String(err)}`);
      }
    },
    [settings, showToast]
  );

  const handleGenerate = useCallback(async () => {
    if (!imageFile || isGenerating) return;

    setError(null);
    setIsGenerating(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await generate3DOnCloud({
        imageFile,
        settings,
        apiSettings,
        onStatus: setQueueStatus,
        signal: controller.signal,
      });

      const baseName = imageFile.name.replace(/\.[^.]+$/, '') || 'Generated 3D';
      const newModel: GeneratedModel = {
        id: `cloud-${Date.now()}`,
        name: baseName,
        createdAt: Date.now(),
        source: result.sourceLabel,
        sourceId: apiSettings.activeProvider,
        format: result.glbUrl ? 'glb' : 'obj',
        glbUrl: result.glbUrl,
        glbBlob: result.glbBlob,
        objUrl: result.objUrl,
        objBlob: result.objBlob,
        fileSizeBytes: result.glbBlob?.size ?? result.objBlob?.size,
        inputPreviewUrl: imagePreviewUrl ?? undefined,
        settings: { ...settings },
        isSample: false,
      };

      setHistory((prev) => [newModel, ...prev]);
      setActiveModel(newModel);
      setMobileTab('viewport');
      showToast('3D model generated on cloud GPU!');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setQueueStatus(IDLE_STATUS);
        showToast('Generation cancelled');
      } else {
        const cloudErr = err as CloudGenerationError;
        setError(cloudErr);
        setQueueStatus({
          stage: 'error',
          progress: 0,
          message: cloudErr.title,
        });
      }
    } finally {
      setIsGenerating(false);
      abortRef.current = null;
    }
  }, [apiSettings, imageFile, imagePreviewUrl, isGenerating, settings, showToast]);

  const handleCancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  const handleModelLoaded = useCallback(
    (id: string, stats: MeshStats, thumbnailDataUrl?: string) => {
      setActiveModel((curr) =>
        curr && curr.id === id
          ? { ...curr, stats, thumbnailDataUrl: curr.thumbnailDataUrl ?? thumbnailDataUrl }
          : curr
      );
      setHistory((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, stats, thumbnailDataUrl: item.thumbnailDataUrl ?? thumbnailDataUrl }
            : item
        )
      );
    },
    []
  );

  const handleDownloadGLB = useCallback(async () => {
    if (!activeModel) return;
    setIsExporting(true);
    try {
      const filename = `${sanitizeFilename(activeModel.name)}.glb`;
      if (activeModel.glbBlob) {
        triggerDownload(activeModel.glbBlob, filename);
        showToast(`Downloaded ${filename}`);
        return;
      }
      const exported = await viewportRef.current?.exportGLB();
      if (exported) {
        triggerDownload(exported, filename);
        showToast(`Exported ${filename}`);
      } else if (activeModel.glbUrl) {
        triggerDownload(activeModel.glbUrl, filename);
        showToast(`Downloading ${filename}`);
      }
    } catch (err) {
      showToast(`GLB export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsExporting(false);
    }
  }, [activeModel, showToast]);

  const handleDownloadOBJ = useCallback(() => {
    if (!activeModel) return;
    setIsExporting(true);
    try {
      const filename = `${sanitizeFilename(activeModel.name)}.obj`;
      if (activeModel.objBlob) {
        triggerDownload(activeModel.objBlob, filename);
        showToast(`Downloaded ${filename}`);
        return;
      }
      const exported = viewportRef.current?.exportOBJ();
      if (exported) {
        triggerDownload(exported, filename);
        showToast(`Exported ${filename} (ready for Blender / SketchUp)`);
      } else if (activeModel.objUrl) {
        triggerDownload(activeModel.objUrl, filename);
        showToast(`Downloading ${filename}`);
      }
    } catch (err) {
      showToast(`OBJ export failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setIsExporting(false);
    }
  }, [activeModel, showToast]);

  const handleDeleteHistory = useCallback((id: string) => {
    setHistory((prev) => {
      const target = prev.find((m) => m.id === id);
      if (target) {
        if (target.glbUrl.startsWith('blob:')) URL.revokeObjectURL(target.glbUrl);
        if (target.objUrl?.startsWith('blob:')) URL.revokeObjectURL(target.objUrl);
      }
      const next = prev.filter((m) => m.id !== id);
      setActiveModel((curr) => (curr?.id === id ? next[0] ?? null : curr));
      return next;
    });
  }, []);

  return (
    <div className="studio-bg flex h-screen w-screen flex-col overflow-hidden text-slate-100">
      <Header
        apiSettings={apiSettings}
        onOpenSettings={() => setSettingsOpen(true)}
        onLoadQuickSample={() => void handleLoadSampleModel('drone')}
        isGenerating={isGenerating}
        mobileTab={mobileTab}
        onChangeMobileTab={setMobileTab}
      />

      {/* Responsive 3-Column Studio Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Sidebar */}
        <div
          className={`${
            mobileTab === 'input' ? 'flex w-full' : 'hidden'
          } h-full shrink-0 lg:flex lg:w-auto`}
        >
          <LeftSidebar
            imageFile={imageFile}
            imagePreviewUrl={imagePreviewUrl}
            imageDimensions={imageDimensions}
            settings={settings}
            apiSettings={apiSettings}
            queueStatus={queueStatus}
            error={error}
            isGenerating={isGenerating}
            onSelectFile={handleSelectFile}
            onSelectSampleImage={(id) => void handleSelectSampleImage(id)}
            onClearImage={handleClearImage}
            onChangeSettings={handleChangeSettings}
            onGenerate={() => void handleGenerate()}
            onCancel={handleCancel}
            onLoadSampleModel={(id) => void handleLoadSampleModel(id)}
            onOpenSettings={() => setSettingsOpen(true)}
            onSwitchFallbackEndpoint={handleSwitchFallbackEndpoint}
          />
        </div>

        {/* Center 3D Viewport */}
        <div
          className={`${
            mobileTab === 'viewport' ? 'flex' : 'hidden'
          } min-w-0 flex-1 lg:flex`}
        >
          <Viewport3D
            ref={viewportRef}
            model={activeModel}
            isGenerating={isGenerating}
            onModelLoaded={handleModelLoaded}
            onLoadSample={(id) => void handleLoadSampleModel(id)}
          />
        </div>

        {/* Right Sidebar */}
        <div
          className={`${
            mobileTab === 'export' ? 'flex w-full' : 'hidden'
          } h-full shrink-0 lg:flex lg:w-auto`}
        >
          <RightSidebar
            activeModel={activeModel}
            history={history}
            isExporting={isExporting}
            onDownloadGLB={() => void handleDownloadGLB()}
            onDownloadOBJ={handleDownloadOBJ}
            onSelectHistory={(m) => {
              setActiveModel(m);
              setMobileTab('viewport');
            }}
            onDeleteHistory={handleDeleteHistory}
            onLoadSample={(id) => void handleLoadSampleModel(id)}
          />
        </div>
      </div>

      {/* Cloud API / Colab Backend Modal */}
      <SettingsModal
        open={settingsOpen}
        apiSettings={apiSettings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveApiSettings}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="pointer-events-none fixed bottom-5 left-1/2 z-50 -translate-x-1/2">
          <div className="glass-panel rounded-full border border-cyan-400/35 bg-[#121621]/95 px-4 py-2 text-xs font-medium text-cyan-200 shadow-glow">
            {toast}
          </div>
        </div>
      )}
    </div>
  );
}
