import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  ImagePlus,
  Layers,
  Loader2,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { CLOUD_ENDPOINTS, QUALITY_PRESETS } from '../config/apiConfig';
import { formatBytes, formatCount } from '../services/exporters';
import { SAMPLE_MODELS, renderSamplePreviewDataUrl } from '../services/sampleModels';
import type {
  ApiSettings,
  CloudGenerationError,
  GenerationSettings,
  PipelineStage,
  QualityLevel,
  QueueStatus,
} from '../types';

interface LeftSidebarProps {
  imageFile: File | null;
  imagePreviewUrl: string | null;
  imageDimensions: { w: number; h: number } | null;
  settings: GenerationSettings;
  apiSettings: ApiSettings;
  queueStatus: QueueStatus;
  error: CloudGenerationError | null;
  isGenerating: boolean;
  onSelectFile: (file: File) => void;
  onSelectSampleImage: (sampleId: 'drone' | 'vase' | 'helmet') => void;
  onClearImage: () => void;
  onChangeSettings: (next: Partial<GenerationSettings>) => void;
  onGenerate: () => void;
  onCancel: () => void;
  onLoadSampleModel: (sampleId: 'drone' | 'vase' | 'helmet') => void;
  onOpenSettings: () => void;
  onSwitchFallbackEndpoint: () => void;
}

const PIPELINE_STEPS: Array<{ id: PipelineStage; label: string }> = [
  { id: 'analyzing', label: 'Analyzing Image' },
  { id: 'meshing', label: 'Generating Base Mesh' },
  { id: 'texturing', label: 'Baking Textures' },
  { id: 'finalizing', label: 'Finalizing GLB' },
];

const STAGE_ORDER: Record<PipelineStage, number> = {
  idle: -1,
  analyzing: 0,
  meshing: 1,
  texturing: 2,
  finalizing: 3,
  done: 4,
  error: -1,
};

export function LeftSidebar({
  imageFile,
  imagePreviewUrl,
  imageDimensions,
  settings,
  apiSettings,
  queueStatus,
  error,
  isGenerating,
  onSelectFile,
  onSelectSampleImage,
  onClearImage,
  onChangeSettings,
  onGenerate,
  onCancel,
  onLoadSampleModel,
  onOpenSettings,
  onSwitchFallbackEndpoint,
}: LeftSidebarProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const endpoint = CLOUD_ENDPOINTS[apiSettings.activeProvider];
  const currentStageIdx = STAGE_ORDER[queueStatus.stage];

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(file.type)) return;
    onSelectFile(file);
  };

  return (
    <aside className="glass-panel flex h-full w-full flex-col overflow-y-auto border-r border-white/[0.08] p-4 lg:w-[320px] xl:w-[340px]">
      {/* Upload Zone */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <ImagePlus className="h-3.5 w-3.5 text-cyan-400" />
            Input Image
          </h2>
          {imageFile && (
            <button
              type="button"
              onClick={onClearImage}
              disabled={isGenerating}
              className="flex items-center gap-1 text-[11px] text-slate-400 transition hover:text-rose-400 disabled:opacity-50"
            >
              <Trash2 className="h-3 w-3" />
              Clear
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => !isGenerating && inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if ((e.key === 'Enter' || e.key === ' ') && !isGenerating) {
              inputRef.current?.click();
            }
          }}
          className={`group relative flex cursor-pointer flex-col items-center justify-center overflow-hidden rounded-xl border border-dashed transition ${
            isDragging
              ? 'border-cyan-400 bg-cyan-500/10 shadow-glow'
              : imagePreviewUrl
                ? 'border-white/15 bg-[#0b0d12]'
                : 'border-white/15 bg-white/[0.02] hover:border-cyan-400/60 hover:bg-white/[0.04]'
          } ${imagePreviewUrl ? 'h-48' : 'h-40'}`}
        >
          {imagePreviewUrl ? (
            <>
              <img
                src={imagePreviewUrl}
                alt="Uploaded reference"
                className="h-full w-full object-contain p-2"
              />
              <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 via-black/60 to-transparent px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-medium text-white">
                    {imageFile?.name ?? 'reference.png'}
                  </p>
                  <p className="font-mono text-[10px] text-slate-300">
                    {imageDimensions ? `${imageDimensions.w}×${imageDimensions.h} · ` : ''}
                    {formatBytes(imageFile?.size)}
                  </p>
                </div>
                <span className="rounded-md bg-white/15 px-2 py-1 text-[10px] font-medium text-white backdrop-blur-sm transition group-hover:bg-cyan-500/30">
                  Replace
                </span>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center gap-2 px-4 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500/20 to-violet-500/20 ring-1 ring-inset ring-cyan-400/25 transition group-hover:scale-105">
                <Upload className="h-5 w-5 text-cyan-300" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-200">
                  Drop image or <span className="text-cyan-300">browse</span>
                </p>
                <p className="mt-0.5 text-[10px] text-slate-500">PNG, JPG or WEBP · Single subject works best</p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Sample Input Chips */}
        <div className="space-y-1.5">
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
            Try sample input
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {SAMPLE_MODELS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isGenerating}
                onClick={() => onSelectSampleImage(sample.id)}
                className="glass-card glass-card-hover flex items-center gap-1.5 rounded-lg p-1 text-left disabled:opacity-50"
                title={`Use ${sample.name} reference image`}
              >
                <img
                  src={renderSamplePreviewDataUrl(sample.id, 64)}
                  alt={sample.name}
                  className="h-7 w-7 shrink-0 rounded-md object-cover"
                />
                <span className="truncate text-[10px] font-medium text-slate-300">
                  {sample.id === 'drone' ? 'Drone' : sample.id === 'vase' ? 'Vase' : 'Helm'}
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="my-4 h-px bg-white/[0.07]" />

      {/* Controls */}
      <section className="space-y-4">
        <h2 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Sliders className="h-3.5 w-3.5 text-violet-400" />
          Generation Settings
        </h2>

        {/* Remove Background Toggle */}
        <div className="glass-card flex items-center justify-between rounded-xl px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <Scissors className="h-4 w-4 text-cyan-300" />
            <div>
              <p className="text-xs font-medium text-slate-100">Remove Background</p>
              <p className="text-[10px] text-slate-400">Auto-segment subject on cloud</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.removeBackground}
            disabled={isGenerating}
            onClick={() => onChangeSettings({ removeBackground: !settings.removeBackground })}
            className={`relative h-5 w-9 shrink-0 rounded-full transition ${
              settings.removeBackground ? 'bg-cyan-500 shadow-[0_0_10px_rgba(34,211,238,0.5)]' : 'bg-white/15'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                settings.removeBackground ? 'translate-x-[18px]' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Quality Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-200">Quality / Resolution</span>
            <span className="font-mono text-[10px] text-cyan-300">
              {QUALITY_PRESETS[settings.quality].textureSize}px
            </span>
          </div>
          <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-black/30 p-1 ring-1 ring-inset ring-white/[0.06]">
            {(['draft', 'standard', 'high'] as QualityLevel[]).map((q) => {
              const active = settings.quality === q;
              return (
                <button
                  key={q}
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onChangeSettings({ quality: q })}
                  className={`rounded-lg py-2 text-center transition ${
                    active
                      ? 'bg-gradient-to-br from-cyan-500/25 to-violet-500/25 text-white ring-1 ring-inset ring-cyan-400/50 shadow-sm'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
                  }`}
                >
                  <div className="text-[11px] font-semibold">{QUALITY_PRESETS[q].label}</div>
                  <div className="text-[9px] text-slate-400">
                    {QUALITY_PRESETS[q].textureSize}px
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* PBR Textures Toggle */}
        <div className="glass-card flex items-center justify-between rounded-xl px-3 py-2.5">
          <div className="flex items-center gap-2.5">
            <Layers className="h-4 w-4 text-violet-300" />
            <div>
              <p className="text-xs font-medium text-slate-100">PBR Textures</p>
              <p className="text-[10px] text-slate-400">Albedo · Roughness · Metallic</p>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enablePBR}
            disabled={isGenerating}
            onClick={() => onChangeSettings({ enablePBR: !settings.enablePBR })}
            className={`relative h-5 w-9 shrink-0 rounded-full transition ${
              settings.enablePBR ? 'bg-violet-500 shadow-[0_0_10px_rgba(139,92,246,0.5)]' : 'bg-white/15'
            }`}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${
                settings.enablePBR ? 'translate-x-[18px]' : 'translate-x-0.5'
              }`}
            />
          </button>
        </div>

        {/* Polycount Slider */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-200">Mesh Polycount</span>
            <span className="rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {formatCount(settings.polycount)} faces
            </span>
          </div>
          <input
            type="range"
            min={5000}
            max={100000}
            step={5000}
            disabled={isGenerating}
            value={settings.polycount}
            onChange={(e) => onChangeSettings({ polycount: Number(e.target.value) })}
            className="neon-slider w-full cursor-pointer"
          />
          <div className="flex justify-between text-[10px] text-slate-500">
            <span>Low-poly (5k)</span>
            <span>Balanced (35k)</span>
            <span>High (100k)</span>
          </div>
        </div>

        {/* Active Backend Quick Info */}
        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-card glass-card-hover flex w-full items-center justify-between rounded-xl px-3 py-2 text-left"
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-200">
              <Cloud className="h-3.5 w-3.5 text-cyan-400" />
              <span className="truncate">{endpoint.name}</span>
            </div>
            <p className="truncate font-mono text-[10px] text-slate-500">
              {apiSettings.activeProvider === 'custom'
                ? apiSettings.customUrl || 'Click to paste Colab URL'
                : apiSettings.activeProvider === 'triposr'
                  ? apiSettings.triposrMirror
                  : endpoint.spaceId}
            </p>
          </div>
          <span className="shrink-0 rounded-md bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
            Switch
          </span>
        </button>
      </section>

      {/* Generate CTA + Progress */}
      <div className="mt-auto space-y-3 pt-5">
        {isGenerating ? (
          <button
            type="button"
            onClick={onCancel}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-500/15 py-3 text-sm font-semibold text-rose-300 ring-1 ring-inset ring-rose-500/40 transition hover:bg-rose-500/25"
          >
            <Square className="h-4 w-4 fill-current" />
            Cancel Generation
          </button>
        ) : (
          <button
            type="button"
            onClick={onGenerate}
            disabled={!imageFile}
            className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-cyan-500 via-sky-500 to-violet-600 py-3 text-sm font-semibold text-white shadow-glow transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
          >
            <Wand2 className="h-4 w-4 transition group-hover:rotate-12" />
            <span>Generate 3D Model</span>
          </button>
        )}

        {/* Step-by-Step Progress Tracker */}
        {(isGenerating || queueStatus.stage === 'done') && (
          <div className="glass-card space-y-2.5 rounded-xl p-3">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 font-medium text-cyan-200">
                {queueStatus.stage === 'done' ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />
                )}
                {queueStatus.message}
              </span>
              <span className="font-mono text-slate-300">{queueStatus.progress}%</span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  queueStatus.stage === 'done' ? 'bg-emerald-400' : 'progress-shimmer'
                }`}
                style={{ width: `${queueStatus.progress}%` }}
              />
            </div>

            {queueStatus.detail && (
              <p className="flex items-center justify-between text-[10px] text-slate-400">
                <span className="truncate">{queueStatus.detail}</span>
                {typeof queueStatus.elapsedSeconds === 'number' && (
                  <span className="ml-2 shrink-0 font-mono text-slate-500">
                    {queueStatus.elapsedSeconds}s
                  </span>
                )}
              </p>
            )}

            <div className="grid grid-cols-1 gap-1 pt-0.5">
              {PIPELINE_STEPS.map((step, idx) => {
                const done = currentStageIdx > idx || queueStatus.stage === 'done';
                const active = currentStageIdx === idx && queueStatus.stage !== 'done';
                return (
                  <div
                    key={step.id}
                    className={`flex items-center gap-2 text-[10px] ${
                      done
                        ? 'text-emerald-300'
                        : active
                          ? 'font-medium text-cyan-300'
                          : 'text-slate-500'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        done
                          ? 'bg-emerald-400'
                          : active
                            ? 'animate-pulse bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
                            : 'bg-slate-600'
                      }`}
                    />
                    <span>{step.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Graceful Fallback Error Banner */}
        {error && (
          <div className="space-y-2.5 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-amber-200">{error.title}</p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-amber-100/80">
                  {error.message}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => onLoadSampleModel('drone')}
                className="flex items-center gap-1 rounded-lg bg-cyan-500/20 px-2.5 py-1.5 text-[11px] font-medium text-cyan-200 ring-1 ring-inset ring-cyan-400/40 transition hover:bg-cyan-500/30"
              >
                <Sparkles className="h-3 w-3" />
                Load Sample .GLB
              </button>
              <button
                type="button"
                onClick={onSwitchFallbackEndpoint}
                className="rounded-lg bg-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 transition hover:bg-white/15"
              >
                Try Next Space
              </button>
              <button
                type="button"
                onClick={onOpenSettings}
                className="rounded-lg bg-white/5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 ring-1 ring-inset ring-white/10 transition hover:bg-white/10"
              >
                Colab URL
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
