import type { ApiSettings, CloudEndpointConfig, CloudProviderId, QualityLevel } from '../types';

/**
 * Modular Cloud API Configuration for Forge3D Studio.
 * All heavy AI inference runs on remote cloud GPUs (Hugging Face ZeroGPU Spaces or your own Google Colab T4).
 * Zero local GPU/RAM is used for 3D generation or texture baking.
 */
export const CLOUD_ENDPOINTS: Record<CloudProviderId, CloudEndpointConfig> = {
  trellis: {
    id: 'trellis',
    name: 'TRELLIS (PBR)',
    badge: 'Best Textures',
    description: 'High-fidelity structured 3D latents with baked PBR textures (.glb).',
    spaceId: 'trellis-community/TRELLIS',
    defaultStatus: 'online',
    supportsPBR: true,
    supportsRemoveBg: true,
    nativeFormats: ['glb'],
    estimatedTime: '~30–60s',
    docsUrl: 'https://huggingface.co/spaces/trellis-community/TRELLIS',
  },
  instantmesh: {
    id: 'instantmesh',
    name: 'InstantMesh',
    badge: 'GLB + OBJ',
    description: 'Multi-view reconstruction outputting both native .glb and .obj meshes.',
    spaceId: 'TencentARC/InstantMesh',
    defaultStatus: 'online',
    supportsPBR: true,
    supportsRemoveBg: true,
    nativeFormats: ['glb', 'obj'],
    estimatedTime: '~25–55s',
    docsUrl: 'https://huggingface.co/spaces/TencentARC/InstantMesh',
  },
  triposg: {
    id: 'triposg',
    name: 'TripoSG',
    badge: 'High Detail',
    description: 'Rectified-flow 3D generation with sharp geometry and optional texture pass.',
    spaceId: 'VAST-AI/TripoSG',
    defaultStatus: 'online',
    supportsPBR: true,
    supportsRemoveBg: true,
    nativeFormats: ['glb'],
    estimatedTime: '~20–50s',
    docsUrl: 'https://huggingface.co/spaces/VAST-AI/TripoSG',
  },
  triposr: {
    id: 'triposr',
    name: 'TripoSR',
    badge: 'Mirror / Fast',
    description: 'Ultra-fast feedforward reconstruction (uses community mirror while official space is down).',
    spaceId: 'Pheerakarn/TripoSR',
    defaultStatus: 'unstable',
    supportsPBR: false,
    supportsRemoveBg: true,
    nativeFormats: ['obj', 'glb'],
    estimatedTime: '~10–25s',
    docsUrl: 'https://huggingface.co/spaces/stabilityai/TripoSR',
  },
  custom: {
    id: 'custom',
    name: 'Custom Colab / Gradio',
    badge: 'Your T4 GPU',
    description: 'Paste any Google Colab (*.gradio.live), Ngrok, or self-hosted Gradio server URL.',
    spaceId: '',
    defaultStatus: 'custom',
    supportsPBR: true,
    supportsRemoveBg: true,
    nativeFormats: ['glb', 'obj'],
    estimatedTime: 'Queue-free',
    docsUrl: 'https://colab.research.google.com/',
  },
};

export const ENDPOINT_LIST: CloudEndpointConfig[] = [
  CLOUD_ENDPOINTS.trellis,
  CLOUD_ENDPOINTS.instantmesh,
  CLOUD_ENDPOINTS.triposg,
  CLOUD_ENDPOINTS.triposr,
  CLOUD_ENDPOINTS.custom,
];

export const TRIPOSR_MIRRORS = [
  'Pheerakarn/TripoSR',
  'Jose16062007/TripoSR',
  'stabilityai/TripoSR',
];

export interface QualityPresetParams {
  label: string;
  subtitle: string;
  textureSize: number;
  trellisSteps: number;
  instantMeshSteps: number;
  tripoSGSteps: number;
  meshSimplify: number; // higher = more simplification in TRELLIS
}

export const QUALITY_PRESETS: Record<QualityLevel, QualityPresetParams> = {
  draft: {
    label: 'Draft',
    subtitle: 'Fast · 512px tex',
    textureSize: 512,
    trellisSteps: 8,
    instantMeshSteps: 30,
    tripoSGSteps: 20,
    meshSimplify: 0.97,
  },
  standard: {
    label: 'Standard',
    subtitle: 'Balanced · 1024px',
    textureSize: 1024,
    trellisSteps: 12,
    instantMeshSteps: 50,
    tripoSGSteps: 35,
    meshSimplify: 0.94,
  },
  high: {
    label: 'High',
    subtitle: 'Crisp · 2048px',
    textureSize: 2048,
    trellisSteps: 18,
    instantMeshSteps: 75,
    tripoSGSteps: 50,
    meshSimplify: 0.9,
  },
};

const STORAGE_KEY = 'forge3d_studio_api_settings_v1';

export const DEFAULT_API_SETTINGS: ApiSettings = {
  activeProvider: 'trellis',
  customUrl: '',
  hfToken: '',
  triposrMirror: 'Pheerakarn/TripoSR',
};

export function loadApiSettings(): ApiSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_API_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ApiSettings>;
    return {
      activeProvider:
        parsed.activeProvider && parsed.activeProvider in CLOUD_ENDPOINTS
          ? parsed.activeProvider
          : DEFAULT_API_SETTINGS.activeProvider,
      customUrl: typeof parsed.customUrl === 'string' ? parsed.customUrl : '',
      hfToken: typeof parsed.hfToken === 'string' ? parsed.hfToken : '',
      triposrMirror:
        typeof parsed.triposrMirror === 'string' && parsed.triposrMirror.trim()
          ? parsed.triposrMirror.trim()
          : DEFAULT_API_SETTINGS.triposrMirror,
    };
  } catch {
    return DEFAULT_API_SETTINGS;
  }
}

export function saveApiSettings(settings: ApiSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
