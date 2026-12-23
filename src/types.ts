export type QualityLevel = 'draft' | 'standard' | 'high';

export type ViewMode = 'textured' | 'clay' | 'wireframe';

export type LightingPreset = 'studio' | 'cyber' | 'daylight' | 'rim';

export type PipelineStage =
  | 'idle'
  | 'analyzing'
  | 'meshing'
  | 'texturing'
  | 'finalizing'
  | 'done'
  | 'error';

export type CloudProviderId =
  | 'trellis'
  | 'instantmesh'
  | 'triposg'
  | 'triposr'
  | 'custom';

export interface CloudEndpointConfig {
  id: CloudProviderId;
  name: string;
  badge: string;
  description: string;
  spaceId: string;
  defaultStatus: 'online' | 'unstable' | 'custom';
  supportsPBR: boolean;
  supportsRemoveBg: boolean;
  nativeFormats: Array<'glb' | 'obj'>;
  estimatedTime: string;
  docsUrl: string;
}

export interface GenerationSettings {
  quality: QualityLevel;
  enablePBR: boolean;
  removeBackground: boolean;
  polycount: number; // 5000 to 100000 faces
  seed: number;
}

export interface QueueStatus {
  stage: PipelineStage;
  progress: number; // 0 to 100
  message: string;
  detail?: string;
  queuePosition?: number | null;
  queueSize?: number | null;
  etaSeconds?: number | null;
  endpointLabel?: string;
  elapsedSeconds?: number;
}

export interface MeshStats {
  vertices: number;
  triangles: number;
  meshes: number;
  materials: number;
  hasTextures: boolean;
  dimensions: { x: number; y: number; z: number };
}

export interface GeneratedModel {
  id: string;
  name: string;
  createdAt: number;
  source: string;
  sourceId: CloudProviderId | 'sample';
  format: 'glb' | 'obj';
  glbUrl: string;
  glbBlob?: Blob;
  objUrl?: string;
  objBlob?: Blob;
  fileSizeBytes?: number;
  thumbnailDataUrl?: string;
  inputPreviewUrl?: string;
  settings: GenerationSettings;
  stats?: MeshStats;
  isSample?: boolean;
}

export interface ApiSettings {
  activeProvider: CloudProviderId;
  customUrl: string;
  hfToken: string;
  triposrMirror: string;
}

export interface CloudGenerationError {
  title: string;
  message: string;
  raw?: string;
  isQueueBusy: boolean;
  isUnavailable: boolean;
  queuePosition?: number | null;
  etaSeconds?: number | null;
}
