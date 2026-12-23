import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import {
  Box,
  Camera,
  Grid3X3,
  Loader2,
  RotateCcw,
  RotateCw,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  computeMeshStats,
  exportObjectToGLB,
  exportObjectToOBJ,
  formatCount,
} from '../services/exporters';
import { LIGHTING_PRESETS, buildProceduralEnvironment } from '../services/hdriPresets';
import { SAMPLE_MODELS, renderSamplePreviewDataUrl } from '../services/sampleModels';
import type {
  GeneratedModel,
  LightingPreset,
  MeshStats,
  ViewMode,
} from '../types';

export interface Viewport3DHandle {
  exportGLB: () => Promise<Blob | null>;
  exportOBJ: () => Blob | null;
  resetCamera: () => void;
  captureScreenshot: () => string | null;
}

interface Viewport3DProps {
  model: GeneratedModel | null;
  isGenerating: boolean;
  onModelLoaded: (id: string, stats: MeshStats, thumbnailDataUrl?: string) => void;
  onLoadSample: (sampleId: 'drone' | 'vase' | 'helmet') => void;
}

const DEFAULT_CAM_POS = new THREE.Vector3(2.9, 1.9, 3.4);
const DEFAULT_TARGET = new THREE.Vector3(0, 0.85, 0);

function applyViewModeToModel(
  root: THREE.Object3D,
  mode: ViewMode,
  originals: Map<THREE.Mesh, THREE.Material | THREE.Material[]>,
  clayMat: THREE.MeshStandardMaterial,
  wireMat: THREE.MeshBasicMaterial
) {
  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      if (mode === 'textured') {
        const orig = originals.get(mesh);
        if (orig) mesh.material = orig;
      } else if (mode === 'clay') {
        mesh.material = clayMat;
      } else {
        mesh.material = wireMat;
      }
    }
  });
}

function centerAndNormalize(root: THREE.Object3D): THREE.Group {
  const wrapper = new THREE.Group();
  wrapper.add(root);

  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) return wrapper;

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const maxDim = Math.max(size.x, size.y, size.z, 0.001);
  const targetSize = 1.9;
  const scale = targetSize / maxDim;

  root.scale.multiplyScalar(scale);
  root.position.sub(center.multiplyScalar(scale));

  // Sit neatly on y = 0 studio floor
  const groundedBox = new THREE.Box3().setFromObject(root);
  root.position.y -= groundedBox.min.y - 0.02;

  return wrapper;
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      mesh.geometry?.dispose();
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((mat) => {
        if (!mat) return;
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        mat.dispose();
      });
    }
  });
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(
  function Viewport3D({ model, isGenerating, onModelLoaded, onLoadSample }, ref) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [viewMode, setViewMode] = useState<ViewMode>('textured');
    const [lighting, setLighting] = useState<LightingPreset>('studio');
    const [showGrid, setShowGrid] = useState(true);
    const [autoRotate, setAutoRotate] = useState(true);
    const [isLoadingMesh, setIsLoadingMesh] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);

    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const envTexRef = useRef<THREE.Texture | null>(null);
    const lightsRef = useRef<{
      ambient: THREE.AmbientLight;
      key: THREE.DirectionalLight;
      fill: THREE.DirectionalLight;
      rim: THREE.DirectionalLight;
    } | null>(null);
    const gridRef = useRef<THREE.GridHelper | null>(null);
    const modelGroupRef = useRef<THREE.Group | null>(null);
    const originalMatsRef = useRef<Map<THREE.Mesh, THREE.Material | THREE.Material[]>>(new Map());
    const clayMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const wireMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
    const viewModeRef = useRef<ViewMode>(viewMode);
    const onModelLoadedRef = useRef(onModelLoaded);

    viewModeRef.current = viewMode;
    onModelLoadedRef.current = onModelLoaded;

    // Expose imperative methods for exporting GLB/OBJ directly from the active scene
    useImperativeHandle(ref, () => ({
      exportGLB: async () => {
        if (!modelGroupRef.current) return null;
        // Always export with original textured PBR materials
        const prevMode = viewModeRef.current;
        if (prevMode !== 'textured' && clayMatRef.current && wireMatRef.current) {
          applyViewModeToModel(
            modelGroupRef.current,
            'textured',
            originalMatsRef.current,
            clayMatRef.current,
            wireMatRef.current
          );
        }
        try {
          return await exportObjectToGLB(modelGroupRef.current);
        } finally {
          if (prevMode !== 'textured' && clayMatRef.current && wireMatRef.current) {
            applyViewModeToModel(
              modelGroupRef.current,
              prevMode,
              originalMatsRef.current,
              clayMatRef.current,
              wireMatRef.current
            );
          }
        }
      },
      exportOBJ: () => {
        if (!modelGroupRef.current) return null;
        return exportObjectToOBJ(modelGroupRef.current);
      },
      resetCamera: () => {
        if (cameraRef.current && controlsRef.current) {
          cameraRef.current.position.copy(DEFAULT_CAM_POS);
          controlsRef.current.target.copy(DEFAULT_TARGET);
          controlsRef.current.update();
        }
      },
      captureScreenshot: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const camera = cameraRef.current;
        if (!renderer || !scene || !camera) return null;
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      },
    }));

    // Initialize Three.js Scene once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(LIGHTING_PRESETS.studio.bgColor);
      scene.fog = new THREE.FogExp2('#0f1115', 0.055);
      sceneRef.current = scene;

      const width = container.clientWidth || 800;
      const height = container.clientHeight || 600;
      const camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 100);
      camera.position.copy(DEFAULT_CAM_POS);
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = LIGHTING_PRESETS.studio.exposure;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.copy(DEFAULT_TARGET);
      controls.enableDamping = true;
      controls.dampingFactor = 0.07;
      controls.minDistance = 0.9;
      controls.maxDistance = 14;
      controls.maxPolarAngle = Math.PI / 1.85;
      controls.autoRotate = true;
      controls.autoRotateSpeed = 1.25;
      controls.update();
      controlsRef.current = controls;

      // Studio 3-point lighting
      const ambient = new THREE.AmbientLight('#ffffff', LIGHTING_PRESETS.studio.ambientIntensity);
      const key = new THREE.DirectionalLight('#f8fafc', LIGHTING_PRESETS.studio.keyIntensity);
      key.position.set(4.5, 6.5, 4.5);
      key.castShadow = true;
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.near = 0.5;
      key.shadow.camera.far = 20;
      key.shadow.camera.left = -3;
      key.shadow.camera.right = 3;
      key.shadow.camera.top = 3;
      key.shadow.camera.bottom = -3;
      key.shadow.bias = -0.0005;

      const fill = new THREE.DirectionalLight('#93c5fd', LIGHTING_PRESETS.studio.fillIntensity);
      fill.position.set(-5, 2.5, 2.5);

      const rim = new THREE.DirectionalLight('#a78bfa', LIGHTING_PRESETS.studio.rimIntensity);
      rim.position.set(-2, 3.5, -5.5);

      scene.add(ambient, key, fill, rim);
      lightsRef.current = { ambient, key, fill, rim };

      // Initial procedural environment
      const env = buildProceduralEnvironment(renderer, 'studio');
      scene.environment = env;
      envTexRef.current = env;

      // Grid floor + subtle shadow catcher
      const grid = new THREE.GridHelper(14, 28, '#0891b2', '#1f2937');
      grid.position.y = 0;
      (grid.material as THREE.Material).transparent = true;
      (grid.material as THREE.Material).opacity = 0.55;
      scene.add(grid);
      gridRef.current = grid;

      const shadowPlane = new THREE.Mesh(
        new THREE.CircleGeometry(4.5, 48),
        new THREE.ShadowMaterial({ opacity: 0.35 })
      );
      shadowPlane.rotation.x = -Math.PI / 2;
      shadowPlane.position.y = 0.001;
      shadowPlane.receiveShadow = true;
      scene.add(shadowPlane);

      // Shared alternate materials
      clayMatRef.current = new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.72,
        metalness: 0.04,
      });
      wireMatRef.current = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        wireframe: true,
        transparent: true,
        opacity: 0.78,
      });

      // ResizeObserver for responsive panels
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(1, entry.contentRect.width);
          const h = Math.max(1, entry.contentRect.height);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      });
      ro.observe(container);

      let frameId = 0;
      const animate = () => {
        frameId = requestAnimationFrame(animate);
        controls.update();
        renderer.render(scene, camera);
      };
      animate();

      return () => {
        cancelAnimationFrame(frameId);
        ro.disconnect();
        controls.dispose();
        if (modelGroupRef.current) {
          disposeObject3D(modelGroupRef.current);
          modelGroupRef.current = null;
        }
        envTexRef.current?.dispose();
        clayMatRef.current?.dispose();
        wireMatRef.current?.dispose();
        shadowPlane.geometry.dispose();
        (shadowPlane.material as THREE.Material).dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === container) {
          container.removeChild(renderer.domElement);
        }
      };
    }, []);

    // Update Lighting / HDRI preset
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      const lights = lightsRef.current;
      if (!scene || !renderer || !lights) return;

      const preset = LIGHTING_PRESETS[lighting];
      scene.background = new THREE.Color(preset.bgColor);
      scene.fog = new THREE.FogExp2(preset.bgColor, 0.055);
      renderer.toneMappingExposure = preset.exposure;

      lights.ambient.intensity = preset.ambientIntensity;
      lights.key.color.set(preset.keyColor);
      lights.key.intensity = preset.keyIntensity;
      lights.fill.color.set(preset.fillColor);
      lights.fill.intensity = preset.fillIntensity;
      lights.rim.color.set(preset.rimColor);
      lights.rim.intensity = preset.rimIntensity;

      const newEnv = buildProceduralEnvironment(renderer, lighting);
      envTexRef.current?.dispose();
      envTexRef.current = newEnv;
      scene.environment = newEnv;

      if (gridRef.current) {
        scene.remove(gridRef.current);
        gridRef.current.geometry.dispose();
        (gridRef.current.material as THREE.Material).dispose();
        const nextGrid = new THREE.GridHelper(14, 28, preset.gridCenterColor, preset.gridColor);
        (nextGrid.material as THREE.Material).transparent = true;
        (nextGrid.material as THREE.Material).opacity = 0.55;
        nextGrid.visible = showGrid;
        scene.add(nextGrid);
        gridRef.current = nextGrid;
      }
    }, [lighting, showGrid]);

    // Grid visibility toggle
    useEffect(() => {
      if (gridRef.current) gridRef.current.visible = showGrid;
    }, [showGrid]);

    // Auto-rotate toggle
    useEffect(() => {
      if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
    }, [autoRotate]);

    // View mode switch (Textured PBR / Clay / Wireframe)
    useEffect(() => {
      if (!modelGroupRef.current || !clayMatRef.current || !wireMatRef.current) return;
      applyViewModeToModel(
        modelGroupRef.current,
        viewMode,
        originalMatsRef.current,
        clayMatRef.current,
        wireMatRef.current
      );
    }, [viewMode]);

    // Load active 3D model into scene
    useEffect(() => {
      const scene = sceneRef.current;
      if (!scene) return;

      let cancelled = false;

      if (modelGroupRef.current) {
        scene.remove(modelGroupRef.current);
        disposeObject3D(modelGroupRef.current);
        modelGroupRef.current = null;
        originalMatsRef.current.clear();
      }

      if (!model) {
        setLoadError(null);
        setIsLoadingMesh(false);
        return;
      }

      setIsLoadingMesh(true);
      setLoadError(null);

      const finalizeLoaded = (loadedRoot: THREE.Object3D) => {
        if (cancelled) {
          disposeObject3D(loadedRoot);
          return;
        }

        const mats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
        loadedRoot.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            const mesh = child as THREE.Mesh;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            if (!mesh.geometry.attributes.normal) {
              mesh.geometry.computeVertexNormals();
            }
            if (!mesh.material) {
              mesh.material = new THREE.MeshStandardMaterial({
                color: '#cbd5e1',
                roughness: 0.5,
                metalness: 0.2,
              });
            }
            mats.set(mesh, mesh.material);
          }
        });

        const wrapped = centerAndNormalize(loadedRoot);
        scene.add(wrapped);
        modelGroupRef.current = wrapped;
        originalMatsRef.current = mats;

        if (clayMatRef.current && wireMatRef.current) {
          applyViewModeToModel(wrapped, viewModeRef.current, mats, clayMatRef.current, wireMatRef.current);
        }

        // Reset camera neatly for newly loaded model
        if (cameraRef.current && controlsRef.current) {
          cameraRef.current.position.copy(DEFAULT_CAM_POS);
          controlsRef.current.target.copy(DEFAULT_TARGET);
          controlsRef.current.update();
        }

        const stats = computeMeshStats(wrapped);

        // Capture a clean live thumbnail for cloud-generated models
        let thumbnailDataUrl: string | undefined;
        if (!model.thumbnailDataUrl && rendererRef.current && cameraRef.current) {
          rendererRef.current.render(scene, cameraRef.current);
          thumbnailDataUrl = rendererRef.current.domElement.toDataURL('image/png');
        }

        setIsLoadingMesh(false);
        onModelLoadedRef.current(model.id, stats, thumbnailDataUrl);
      };

      const url = model.glbUrl || model.objUrl || '';
      const isObj = model.format === 'obj' && !model.glbUrl;

      if (isObj) {
        const loader = new OBJLoader();
        loader.load(
          url,
          (obj) => finalizeLoaded(obj),
          undefined,
          (err) => {
            if (!cancelled) {
              setIsLoadingMesh(false);
              setLoadError(`Could not parse OBJ model: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
        );
      } else {
        const loader = new GLTFLoader();
        loader.load(
          url,
          (gltf) => finalizeLoaded(gltf.scene),
          undefined,
          (err) => {
            if (!cancelled) {
              setIsLoadingMesh(false);
              setLoadError(`Could not load GLB model: ${err instanceof Error ? err.message : String(err)}`);
            }
          }
        );
      }

      return () => {
        cancelled = true;
      };
    }, [model?.id, model?.glbUrl, model?.objUrl, model?.format]);

    const handleScreenshot = () => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      const camera = cameraRef.current;
      if (!renderer || !scene || !camera) return;
      renderer.render(scene, camera);
      const dataUrl = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${model?.name?.toLowerCase().replace(/\s+/g, '-') || 'forge3d-render'}.png`;
      a.click();
    };

    return (
      <main className="relative flex h-full min-h-[380px] flex-1 flex-col overflow-hidden bg-[#0f1115]">
        {/* Three.js Canvas Mount */}
        <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

        {/* Top Floating Viewport Toolbar */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-10 flex flex-wrap items-center justify-between gap-2">
          {/* View Mode Switch */}
          <div className="glass-panel pointer-events-auto flex items-center gap-0.5 rounded-xl p-1">
            {(
              [
                { id: 'textured', label: 'Textured' },
                { id: 'clay', label: 'Clay' },
                { id: 'wireframe', label: 'Wireframe' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setViewMode(m.id)}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition ${
                  viewMode === m.id
                    ? 'bg-cyan-500/20 text-cyan-200 ring-1 ring-inset ring-cyan-400/40'
                    : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Lighting HDRI + Viewport Toggles */}
          <div className="glass-panel pointer-events-auto flex items-center gap-1 rounded-xl p-1">
            <div className="hidden items-center gap-0.5 border-r border-white/[0.08] pr-1 sm:flex">
              <Sun className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
              {(['studio', 'cyber', 'daylight', 'rim'] as LightingPreset[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setLighting(p)}
                  title={`${LIGHTING_PRESETS[p].label} lighting preset`}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium transition ${
                    lighting === p
                      ? 'bg-white/10 text-white ring-1 ring-inset ring-white/20'
                      : 'text-slate-400 hover:bg-white/[0.05] hover:text-slate-200'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: LIGHTING_PRESETS[p].accent }}
                  />
                  <span className="hidden xl:inline">{LIGHTING_PRESETS[p].label}</span>
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowGrid((v) => !v)}
              title="Toggle grid floor"
              className={`rounded-lg p-1.5 transition ${
                showGrid ? 'bg-cyan-500/15 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Grid3X3 className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              title="Toggle turntable rotation"
              className={`rounded-lg p-1.5 transition ${
                autoRotate ? 'bg-violet-500/20 text-violet-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <RotateCw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                if (cameraRef.current && controlsRef.current) {
                  cameraRef.current.position.copy(DEFAULT_CAM_POS);
                  controlsRef.current.target.copy(DEFAULT_TARGET);
                  controlsRef.current.update();
                }
              }}
              title="Reset camera view"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <RotateCcw className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={handleScreenshot}
              title="Save viewport screenshot"
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            >
              <Camera className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Empty State Hero Overlay */}
        {!model && !isGenerating && !isLoadingMesh && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="glass-panel pointer-events-auto max-w-md space-y-4 rounded-2xl p-6 text-center shadow-2xl">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-500/20 to-violet-600/25 ring-1 ring-inset ring-cyan-400/35">
                <Box className="h-6 w-6 text-cyan-300" />
              </div>
              <div>
                <h1 className="text-lg font-semibold text-white">Interactive 3D Viewport</h1>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Upload a 2D image on the left to generate a textured 3D asset on free cloud GPUs,
                  or load a sample PBR <span className="font-mono text-cyan-300">.GLB</span> below
                  to test lighting, shading modes, and Blender/SketchUp export immediately.
                </p>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {SAMPLE_MODELS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onLoadSample(s.id)}
                    className="glass-card glass-card-hover flex flex-col items-center gap-1.5 rounded-xl p-2"
                  >
                    <img
                      src={renderSamplePreviewDataUrl(s.id, 128)}
                      alt={s.name}
                      className="h-14 w-14 rounded-lg object-cover"
                    />
                    <span className="text-[11px] font-medium text-slate-200">
                      {s.id === 'drone' ? 'Drone Core' : s.id === 'vase' ? 'Aether Vase' : 'Mecha Helm'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Loading Overlay */}
        {(isLoadingMesh || (isGenerating && !model)) && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="glass-panel flex items-center gap-3 rounded-2xl px-5 py-3.5 shadow-xl">
              <Loader2 className="h-5 w-5 animate-spin text-cyan-400" />
              <div className="text-left">
                <p className="text-xs font-semibold text-white">
                  {isGenerating ? 'Generating 3D Asset on Cloud GPU…' : 'Loading 3D Mesh…'}
                </p>
                <p className="text-[10px] text-slate-400">
                  {isGenerating ? 'Check the left sidebar for live queue status' : 'Preparing PBR shaders'}
                </p>
              </div>
            </div>
          </div>
        )}

        {loadError && (
          <div className="pointer-events-none absolute inset-x-4 bottom-16 flex justify-center">
            <div className="pointer-events-auto rounded-xl border border-rose-500/40 bg-rose-950/80 px-4 py-2 text-xs text-rose-200 backdrop-blur-md">
              {loadError}
            </div>
          </div>
        )}

        {/* Bottom Floating HUD */}
        <div className="pointer-events-none absolute inset-x-3 bottom-3 z-10 flex items-end justify-between gap-2">
          <div className="glass-panel flex items-center gap-2.5 rounded-xl px-3 py-1.5 text-[11px]">
            {model ? (
              <>
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                <span className="max-w-[160px] truncate font-medium text-white">{model.name}</span>
                {model.stats && (
                  <span className="hidden border-l border-white/10 pl-2.5 font-mono text-[10px] text-slate-400 sm:inline">
                    {formatCount(model.stats.triangles)} tris · {formatCount(model.stats.vertices)} verts
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-400">Ready · Drag to orbit, scroll to zoom</span>
            )}
          </div>

          <div className="glass-panel hidden rounded-xl px-2.5 py-1.5 font-mono text-[10px] text-slate-400 sm:block">
            LMB Orbit · RMB Pan · Scroll Zoom
          </div>
        </div>
      </main>
    );
  }
);
