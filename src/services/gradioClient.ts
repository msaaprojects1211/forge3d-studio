import { Client, handle_file } from '@gradio/client';
import { CLOUD_ENDPOINTS, QUALITY_PRESETS } from '../config/apiConfig';
import type {
  ApiSettings,
  CloudGenerationError,
  GenerationSettings,
  QueueStatus,
} from '../types';

const GRADIO_CORS_HOST_RE =
  /(^|\.)(hf\.space|huggingface\.co|gradio\.live|ngrok-free\.app|ngrok\.io|ngrok\.app)$/i;

let gradioFetchPatched = false;
const extraCorsOrigins = new Set<string>();

/**
 * Workaround for @gradio/client v1.19.x hardcoding `credentials: "include"` on cross-origin
 * browser fetches. Public Hugging Face Spaces return `Access-Control-Allow-Origin: <origin>`
 * WITHOUT `Access-Control-Allow-Credentials: true`, so browsers reject every preflight unless
 * credentials mode is `"omit"`.
 */
function ensureCrossOriginGradioFetch(customOrigin?: string): void {
  if (customOrigin) {
    try {
      extraCorsOrigins.add(new URL(customOrigin).origin);
    } catch {
      // ignore invalid URL
    }
  }
  if (gradioFetchPatched || typeof globalThis.fetch !== 'function') return;

  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const rawUrl =
        typeof input === 'string'
          ? input
          : input instanceof URL
            ? input.toString()
            : input.url;
      const parsed = new URL(rawUrl, globalThis.location?.href);
      const isSameOrigin =
        typeof globalThis.location !== 'undefined' && parsed.origin === globalThis.location.origin;
      const isGradioHost =
        GRADIO_CORS_HOST_RE.test(parsed.hostname) || extraCorsOrigins.has(parsed.origin);

      if (!isSameOrigin && isGradioHost) {
        const nextInit: RequestInit = { ...(init ?? {}) };
        if (nextInit.credentials === 'include' || (!nextInit.credentials && input instanceof Request && input.credentials === 'include')) {
          nextInit.credentials = 'omit';
        }
        return originalFetch(input, nextInit);
      }
    } catch {
      // Fall through to normal fetch on URL parse failure
    }
    return originalFetch(input, init);
  };

  gradioFetchPatched = true;
}

export interface CloudGenerationResult {
  glbUrl: string;
  glbBlob?: Blob;
  objUrl?: string;
  objBlob?: Blob;
  sourceLabel: string;
}

export interface SpaceRuntimeInfo {
  stage: string;
  hardware?: string;
  ok: boolean;
}

interface GradioFileLike {
  url?: string;
  path?: string;
  value?: unknown;
  orig_name?: string;
}

function extractFileUrl(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === 'string') {
    if (value.startsWith('http://') || value.startsWith('https://') || value.startsWith('blob:')) {
      return value;
    }
    return null;
  }
  if (typeof value === 'object') {
    const obj = value as GradioFileLike;
    if (typeof obj.url === 'string' && obj.url.length > 0) return obj.url;
    if (obj.value && typeof obj.value === 'object') {
      const nested = extractFileUrl(obj.value);
      if (nested) return nested;
    }
    if (typeof obj.value === 'string' && obj.value.startsWith('http')) {
      return obj.value;
    }
  }
  return null;
}

function findModelUrls(data: unknown): { glbUrl: string | null; objUrl: string | null } {
  const items = Array.isArray(data) ? data : [data];
  let glbUrl: string | null = null;
  let objUrl: string | null = null;

  for (const item of items) {
    const url = extractFileUrl(item);
    if (!url) continue;
    const lower = url.toLowerCase();
    const origName =
      typeof item === 'object' && item !== null && 'orig_name' in item
        ? String((item as GradioFileLike).orig_name ?? '').toLowerCase()
        : '';
    if (lower.includes('.glb') || origName.endsWith('.glb')) {
      glbUrl = glbUrl ?? url;
    } else if (lower.includes('.gltf') || origName.endsWith('.gltf')) {
      glbUrl = glbUrl ?? url;
    } else if (lower.includes('.obj') || origName.endsWith('.obj')) {
      objUrl = objUrl ?? url;
    }
  }

  // Fallback: if nothing matched by extension, check first file URL in model slot
  if (!glbUrl && !objUrl) {
    for (const item of items) {
      const url = extractFileUrl(item);
      if (url && !url.match(/\.(png|jpe?g|webp|mp4|webm|gif)(\?|$)/i)) {
        glbUrl = url;
        break;
      }
    }
  }

  return { glbUrl, objUrl };
}

function formatQueueError(err: unknown, endpointLabel: string): CloudGenerationError {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  const isQueueBusy =
    lower.includes('queue') ||
    lower.includes('busy') ||
    lower.includes('quota') ||
    lower.includes('exceeded') ||
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('too many') ||
    lower.includes('capacity');

  const isUnavailable =
    lower.includes('503') ||
    lower.includes('502') ||
    lower.includes('sleeping') ||
    lower.includes('runtime_error') ||
    lower.includes('runtime error') ||
    lower.includes('not found') ||
    lower.includes('404') ||
    lower.includes('failed to fetch') ||
    lower.includes('cors') ||
    lower.includes('could not resolve') ||
    lower.includes('networkerror');

  if (lower.includes('zerogpu') || lower.includes('quota')) {
    return {
      title: 'Free ZeroGPU Quota Reached',
      message: `${endpointLabel} hit Hugging Face's free GPU quota window. Switch to another Space, connect your free Colab T4 URL, or load a sample textured .GLB to test the viewer.`,
      raw,
      isQueueBusy: true,
      isUnavailable: false,
    };
  }

  if (isQueueBusy) {
    return {
      title: 'Cloud Queue Is Busy',
      message: `${endpointLabel} is currently handling heavy traffic. Try InstantMesh or TripoSG, paste your Colab T4 Gradio URL, or load a sample textured .GLB.`,
      raw,
      isQueueBusy: true,
      isUnavailable: false,
    };
  }

  if (isUnavailable) {
    return {
      title: 'Space Unavailable or Sleeping',
      message: `${endpointLabel} could not be reached right now (it may be sleeping, restarting, or blocked by browser CORS). Try another active Space or paste your own Colab Gradio URL.`,
      raw,
      isQueueBusy: false,
      isUnavailable: true,
    };
  }

  return {
    title: 'Cloud Generation Failed',
    message: raw.length > 220 ? `${raw.slice(0, 220)}…` : raw,
    raw,
    isQueueBusy: false,
    isUnavailable: false,
  };
}

/**
 * Checks Hugging Face Space runtime stage using the public HF REST API.
 */
export async function checkSpaceStatus(spaceId: string): Promise<SpaceRuntimeInfo> {
  if (!spaceId || spaceId.startsWith('http')) {
    return { stage: 'CUSTOM_URL', ok: true };
  }
  try {
    const res = await fetch(`https://huggingface.co/api/spaces/${spaceId}`, {
      method: 'GET',
      cache: 'no-store',
    });
    if (!res.ok) return { stage: `HTTP_${res.status}`, ok: false };
    const data = (await res.json()) as {
      runtime?: { stage?: string; hardware?: { current?: string } };
    };
    const stage = data.runtime?.stage ?? 'UNKNOWN';
    const hardware = data.runtime?.hardware?.current;
    return {
      stage,
      hardware,
      ok: stage === 'RUNNING',
    };
  } catch {
    return { stage: 'UNREACHABLE', ok: false };
  }
}

/**
 * Runs a Gradio .submit() call while streaming exact queue position & ETA back to the UI.
 */
async function submitWithQueueTracking(
  client: Client,
  endpoint: string,
  payload: unknown[] | Record<string, unknown>,
  options: {
    baseProgress: number;
    endProgress: number;
    stage: QueueStatus['stage'];
    label: string;
    endpointLabel: string;
    onStatus: (status: QueueStatus) => void;
    signal?: AbortSignal;
    startTime: number;
  }
): Promise<unknown[]> {
  const job = client.submit(endpoint, payload);

  try {
    for await (const msg of job as AsyncIterable<Record<string, unknown>>) {
      if (options.signal?.aborted) {
        try {
          await (job as { cancel?: () => Promise<void> }).cancel?.();
        } catch {
          // ignore cancel errors
        }
        throw new DOMException('Generation cancelled by user.', 'AbortError');
      }

      const elapsedSeconds = Math.max(0, Math.round((Date.now() - options.startTime) / 1000));

      if (msg.type === 'status') {
        const stageStr = String(msg.stage ?? '');
        const position = typeof msg.position === 'number' ? msg.position : null;
        const size = typeof msg.size === 'number' ? msg.size : null;
        const eta = typeof msg.eta === 'number' ? Math.max(1, Math.round(msg.eta)) : null;

        if (stageStr === 'pending') {
          const posText =
            position !== null
              ? `Queue position #${position + 1}${size ? ` of ${size}` : ''}`
              : 'Waiting in free cloud GPU queue';
          options.onStatus({
            stage: options.stage,
            progress: options.baseProgress + 2,
            message: options.label,
            detail: eta ? `${posText} · ETA ~${eta}s` : posText,
            queuePosition: position !== null ? position + 1 : null,
            queueSize: size,
            etaSeconds: eta,
            endpointLabel: options.endpointLabel,
            elapsedSeconds,
          });
        } else if (stageStr === 'generating') {
          options.onStatus({
            stage: options.stage,
            progress: Math.round((options.baseProgress + options.endProgress) / 2),
            message: options.label,
            detail: eta ? `Running on cloud GPU · ~${eta}s left` : 'Processing on cloud GPU…',
            queuePosition: 0,
            queueSize: size,
            etaSeconds: eta,
            endpointLabel: options.endpointLabel,
            elapsedSeconds,
          });
        } else if (stageStr === 'error') {
          const errMsg = typeof msg.message === 'string' ? msg.message : 'Remote Gradio worker reported an error.';
          throw new Error(errMsg);
        }
      }

      if (msg.type === 'data') {
        const data = msg.data;
        options.onStatus({
          stage: options.stage,
          progress: options.endProgress,
          message: options.label,
          detail: 'Step complete',
          endpointLabel: options.endpointLabel,
          elapsedSeconds,
        });
        return Array.isArray(data) ? data : [data];
      }
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw err;
  }

  throw new Error(`Endpoint ${endpoint} closed without returning data.`);
}

async function fetchRemoteBlob(url: string): Promise<Blob | undefined> {
  try {
    const res = await fetch(url);
    if (!res.ok) return undefined;
    return await res.blob();
  } catch {
    return undefined;
  }
}

export interface GenerateOptions {
  imageFile: File;
  settings: GenerationSettings;
  apiSettings: ApiSettings;
  onStatus: (status: QueueStatus) => void;
  signal?: AbortSignal;
}

/**
 * Main entry point: runs Image -> 3D generation strictly on remote cloud GPUs via @gradio/client.
 * Never loads AI weights or runs inference on the user's laptop.
 */
export async function generate3DOnCloud({
  imageFile,
  settings,
  apiSettings,
  onStatus,
  signal,
}: GenerateOptions): Promise<CloudGenerationResult> {
  const startTime = Date.now();
  const provider = apiSettings.activeProvider;
  const preset = QUALITY_PRESETS[settings.quality];

  let target = '';
  let endpointLabel = CLOUD_ENDPOINTS[provider].name;

  if (provider === 'custom') {
    target = apiSettings.customUrl.trim();
    if (!target) {
      throw {
        title: 'No Colab / Gradio URL Set',
        message: 'Open Cloud Settings and paste your Google Colab (*.gradio.live) or Ngrok URL first, or switch to a public Hugging Face Space.',
        isQueueBusy: false,
        isUnavailable: true,
      } satisfies CloudGenerationError;
    }
    endpointLabel = 'Custom Colab / Gradio';
  } else if (provider === 'triposr') {
    target = apiSettings.triposrMirror.trim() || CLOUD_ENDPOINTS.triposr.spaceId;
    endpointLabel = `TripoSR (${target})`;
  } else {
    target = CLOUD_ENDPOINTS[provider].spaceId;
    endpointLabel = `${CLOUD_ENDPOINTS[provider].name} (${target})`;
  }

  const checkAbort = () => {
    if (signal?.aborted) throw new DOMException('Generation cancelled by user.', 'AbortError');
  };

  try {
    onStatus({
      stage: 'analyzing',
      progress: 8,
      message: 'Analyzing Image',
      detail: `Connecting to ${endpointLabel}…`,
      endpointLabel,
      elapsedSeconds: 0,
    });

    const connectOpts: { events: Array<'data' | 'status'>; hf_token?: `hf_${string}` } = {
      events: ['data', 'status'],
    };
    if (apiSettings.hfToken.trim().startsWith('hf_')) {
      connectOpts.hf_token = apiSettings.hfToken.trim() as `hf_${string}`;
    }

    ensureCrossOriginGradioFetch(provider === 'custom' ? target : undefined);

    const client = await Client.connect(target, connectOpts);
    checkAbort();

    const imageInput = handle_file(imageFile);

    let glbUrl: string | null = null;
    let objUrl: string | null = null;

    if (provider === 'trellis') {
      // Verified live schema for trellis-community/TRELLIS
      try {
        await submitWithQueueTracking(client, '/start_session', [], {
          baseProgress: 10,
          endProgress: 14,
          stage: 'analyzing',
          label: 'Analyzing Image',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        });
      } catch {
        // Session init may be optional on some forks
      }

      let processedImage: unknown = imageInput;
      if (settings.removeBackground) {
        const preRes = await submitWithQueueTracking(client, '/preprocess_image', [imageInput], {
          baseProgress: 14,
          endProgress: 28,
          stage: 'analyzing',
          label: 'Analyzing Image',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        });
        if (preRes[0]) processedImage = preRes[0];
      }

      // Compute mesh_simplify from polycount slider (5k -> 0.98, 100k -> 0.85)
      const polyNorm = Math.min(1, Math.max(0, (settings.polycount - 5000) / 95000));
      const meshSimplify = Number((0.98 - polyNorm * 0.13).toFixed(2));
      const texSize = settings.enablePBR ? preset.textureSize : 512;

      const genRes = await submitWithQueueTracking(
        client,
        '/generate_and_extract_glb',
        [
          processedImage,
          [], // multiimages
          settings.seed,
          7.5, // ss_guidance_strength
          preset.trellisSteps, // ss_sampling_steps
          3.0, // slat_guidance_strength
          preset.trellisSteps, // slat_sampling_steps
          'stochastic', // multiimage_algo
          meshSimplify,
          texSize,
        ],
        {
          baseProgress: 30,
          endProgress: 88,
          stage: 'texturing',
          label: settings.enablePBR ? 'Baking Textures' : 'Generating Base Mesh',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        }
      );

      const found = findModelUrls(genRes);
      glbUrl = found.glbUrl;
      objUrl = found.objUrl;
    } else if (provider === 'instantmesh') {
      // Verified live schema for TencentARC/InstantMesh
      const preRes = await submitWithQueueTracking(
        client,
        '/preprocess',
        [imageInput, settings.removeBackground],
        {
          baseProgress: 12,
          endProgress: 26,
          stage: 'analyzing',
          label: 'Analyzing Image',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        }
      );

      const processed = preRes[0] ?? imageInput;

      await submitWithQueueTracking(
        client,
        '/generate_mvs',
        [processed, preset.instantMeshSteps, settings.seed],
        {
          baseProgress: 28,
          endProgress: 60,
          stage: 'meshing',
          label: 'Generating Base Mesh',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        }
      );

      const meshRes = await submitWithQueueTracking(client, '/make3d', [], {
        baseProgress: 62,
        endProgress: 90,
        stage: 'texturing',
        label: 'Baking Textures',
        endpointLabel,
        onStatus,
        signal,
        startTime,
      });

      const found = findModelUrls(meshRes);
      glbUrl = found.glbUrl;
      objUrl = found.objUrl;
    } else if (provider === 'triposg') {
      // Verified live schema for VAST-AI/TripoSG
      try {
        await submitWithQueueTracking(client, '/start_session', [], {
          baseProgress: 10,
          endProgress: 14,
          stage: 'analyzing',
          label: 'Analyzing Image',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        });
      } catch {
        // Optional session start
      }

      let segImage: unknown = imageInput;
      if (settings.removeBackground) {
        const segRes = await submitWithQueueTracking(client, '/run_segmentation', [imageInput], {
          baseProgress: 14,
          endProgress: 28,
          stage: 'analyzing',
          label: 'Analyzing Image',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        });
        if (segRes[0]) segImage = segRes[0];
      }

      const meshRes = await submitWithQueueTracking(
        client,
        '/image_to_3d',
        [segImage, settings.seed, preset.tripoSGSteps, 7.0, true, settings.polycount],
        {
          baseProgress: 30,
          endProgress: settings.enablePBR ? 65 : 88,
          stage: 'meshing',
          label: 'Generating Base Mesh',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        }
      );

      const baseMesh = meshRes[0];
      const baseFound = findModelUrls(meshRes);
      glbUrl = baseFound.glbUrl;

      if (settings.enablePBR && baseMesh) {
        const texRes = await submitWithQueueTracking(
          client,
          '/run_texture',
          [segImage, baseMesh, settings.seed],
          {
            baseProgress: 66,
            endProgress: 90,
            stage: 'texturing',
            label: 'Baking Textures',
            endpointLabel,
            onStatus,
            signal,
            startTime,
          }
        );
        const texFound = findModelUrls(texRes);
        if (texFound.glbUrl) glbUrl = texFound.glbUrl;
      }
    } else {
      // Dynamic adapter for TripoSR mirrors & Custom Google Colab / Ngrok Gradio URLs
      const apiInfo = await client.view_api();
      const namedEndpoints = Object.keys(apiInfo.named_endpoints ?? {});

      const preferredOrder = [
        '/generate_and_extract_glb',
        '/generate',
        '/image_to_3d',
        '/run',
        '/predict',
      ];
      const chosen =
        preferredOrder.find((ep) => namedEndpoints.includes(ep)) ?? namedEndpoints[0] ?? '/predict';

      const res = await submitWithQueueTracking(
        client,
        chosen,
        chosen === '/generate_and_extract_glb'
          ? [imageInput, [], settings.seed, 7.5, preset.trellisSteps, 3.0, preset.trellisSteps, 'stochastic', preset.meshSimplify, preset.textureSize]
          : [imageInput],
        {
          baseProgress: 20,
          endProgress: 88,
          stage: 'meshing',
          label: 'Generating Base Mesh',
          endpointLabel,
          onStatus,
          signal,
          startTime,
        }
      );

      const found = findModelUrls(res);
      glbUrl = found.glbUrl;
      objUrl = found.objUrl;
    }

    if (!glbUrl && !objUrl) {
      throw new Error(`${endpointLabel} finished, but did not return a downloadable .GLB or .OBJ file.`);
    }

    onStatus({
      stage: 'finalizing',
      progress: 94,
      message: 'Finalizing GLB',
      detail: 'Downloading model asset into browser viewer…',
      endpointLabel,
      elapsedSeconds: Math.round((Date.now() - startTime) / 1000),
    });

    const primaryUrl = glbUrl ?? objUrl!;
    const glbBlob = glbUrl ? await fetchRemoteBlob(glbUrl) : undefined;
    const objBlob = objUrl ? await fetchRemoteBlob(objUrl) : undefined;

    onStatus({
      stage: 'done',
      progress: 100,
      message: 'Model Ready',
      detail: `Generated remotely on ${endpointLabel}`,
      endpointLabel,
      elapsedSeconds: Math.round((Date.now() - startTime) / 1000),
    });

    return {
      glbUrl: glbBlob ? URL.createObjectURL(glbBlob) : primaryUrl,
      glbBlob,
      objUrl: objBlob ? URL.createObjectURL(objBlob) : objUrl ?? undefined,
      objBlob,
      sourceLabel: endpointLabel,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    if (
      typeof err === 'object' &&
      err !== null &&
      'isQueueBusy' in err &&
      'title' in err
    ) {
      throw err as CloudGenerationError;
    }
    throw formatQueueError(err, endpointLabel);
  }
}
