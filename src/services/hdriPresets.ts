import * as THREE from 'three';
import type { LightingPreset } from '../types';

export interface LightingPresetMeta {
  id: LightingPreset;
  label: string;
  accent: string;
  bgColor: string;
  exposure: number;
  ambientIntensity: number;
  keyColor: string;
  keyIntensity: number;
  fillColor: string;
  fillIntensity: number;
  rimColor: string;
  rimIntensity: number;
  gridColor: string;
  gridCenterColor: string;
}

export const LIGHTING_PRESETS: Record<LightingPreset, LightingPresetMeta> = {
  studio: {
    id: 'studio',
    label: 'Studio',
    accent: '#22d3ee',
    bgColor: '#0f1115',
    exposure: 1.15,
    ambientIntensity: 0.45,
    keyColor: '#f8fafc',
    keyIntensity: 2.2,
    fillColor: '#93c5fd',
    fillIntensity: 0.85,
    rimColor: '#a78bfa',
    rimIntensity: 1.4,
    gridColor: '#1f2937',
    gridCenterColor: '#0891b2',
  },
  cyber: {
    id: 'cyber',
    label: 'Cyber Neon',
    accent: '#a855f7',
    bgColor: '#090b12',
    exposure: 1.2,
    ambientIntensity: 0.3,
    keyColor: '#22d3ee',
    keyIntensity: 2.3,
    fillColor: '#c084fc',
    fillIntensity: 1.5,
    rimColor: '#f472b6',
    rimIntensity: 1.8,
    gridColor: '#1e1b4b',
    gridCenterColor: '#8b5cf6',
  },
  daylight: {
    id: 'daylight',
    label: 'Daylight',
    accent: '#f59e0b',
    bgColor: '#151922',
    exposure: 1.2,
    ambientIntensity: 0.65,
    keyColor: '#fff7ed',
    keyIntensity: 2.6,
    fillColor: '#bae6fd',
    fillIntensity: 1.1,
    rimColor: '#fde68a',
    rimIntensity: 0.9,
    gridColor: '#27303f',
    gridCenterColor: '#f59e0b',
  },
  rim: {
    id: 'rim',
    label: 'Rim Dark',
    accent: '#10b981',
    bgColor: '#080a0d',
    exposure: 1.25,
    ambientIntensity: 0.2,
    keyColor: '#e2e8f0',
    keyIntensity: 1.4,
    fillColor: '#334155',
    fillIntensity: 0.45,
    rimColor: '#2dd4bf',
    rimIntensity: 2.6,
    gridColor: '#111827',
    gridCenterColor: '#10b981',
  },
};

/**
 * Generates a crisp procedural studio softbox HDRI environment texture completely locally
 * with PMREMGenerator — zero external .hdr downloads, instant switch, works offline.
 */
export function buildProceduralEnvironment(
  renderer: THREE.WebGLRenderer,
  preset: LightingPreset
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  const panelConfigs: Record<
    LightingPreset,
    Array<{ pos: [number, number, number]; rot: [number, number, number]; scale: [number, number]; color: string; intensity: number }>
  > = {
    studio: [
      { pos: [0, 8, 2], rot: [Math.PI / 2, 0, 0], scale: [12, 8], color: '#ffffff', intensity: 2.4 },
      { pos: [-8, 3, 4], rot: [0, Math.PI / 2, 0], scale: [7, 5], color: '#cffafe', intensity: 1.9 },
      { pos: [8, 2, -3], rot: [0, -Math.PI / 2, 0], scale: [8, 5], color: '#ddd6fe', intensity: 1.7 },
      { pos: [0, -6, 0], rot: [-Math.PI / 2, 0, 0], scale: [16, 16], color: '#1e293b', intensity: 0.6 },
    ],
    cyber: [
      { pos: [-7, 4, 4], rot: [0, Math.PI / 2.2, 0], scale: [10, 4], color: '#22d3ee', intensity: 3.2 },
      { pos: [7, 3, 2], rot: [0, -Math.PI / 2.2, 0], scale: [10, 4], color: '#a855f7', intensity: 3.0 },
      { pos: [0, 8, -5], rot: [Math.PI / 2, 0, 0], scale: [12, 5], color: '#ec4899', intensity: 2.2 },
      { pos: [0, -6, 0], rot: [-Math.PI / 2, 0, 0], scale: [16, 16], color: '#0f172a', intensity: 0.45 },
    ],
    daylight: [
      { pos: [6, 9, 6], rot: [Math.PI / 3, -Math.PI / 4, 0], scale: [10, 10], color: '#fff3d6', intensity: 3.0 },
      { pos: [-8, 5, 0], rot: [0, Math.PI / 2, 0], scale: [12, 8], color: '#93c5fd', intensity: 1.8 },
      { pos: [0, 6, -9], rot: [Math.PI / 5, 0, 0], scale: [14, 6], color: '#e0f2fe', intensity: 1.5 },
      { pos: [0, -6, 0], rot: [-Math.PI / 2, 0, 0], scale: [16, 16], color: '#475569', intensity: 0.7 },
    ],
    rim: [
      { pos: [-6, 4, -7], rot: [0, Math.PI / 5, 0], scale: [6, 9], color: '#2dd4bf', intensity: 3.4 },
      { pos: [6, 4, -7], rot: [0, -Math.PI / 5, 0], scale: [6, 9], color: '#e2e8f0', intensity: 2.5 },
      { pos: [0, 9, 2], rot: [Math.PI / 2, 0, 0], scale: [6, 3], color: '#cbd5e1', intensity: 1.4 },
      { pos: [0, -6, 0], rot: [-Math.PI / 2, 0, 0], scale: [16, 16], color: '#090d16', intensity: 0.3 },
    ],
  };

  // Subtle ambient dome
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeColors: Record<LightingPreset, number> = {
    studio: 0x161b26,
    cyber: 0x120f24,
    daylight: 0x263449,
    rim: 0x0b0f17,
  };
  const domeMat = new THREE.MeshBasicMaterial({
    color: domeColors[preset],
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const planeGeo = new THREE.PlaneGeometry(1, 1);
  const panels = panelConfigs[preset];
  for (const p of panels) {
    const col = new THREE.Color(p.color).multiplyScalar(p.intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(planeGeo, mat);
    mesh.position.set(...p.pos);
    mesh.rotation.set(...p.rot);
    mesh.scale.set(p.scale[0], p.scale[1], 1);
    envScene.add(mesh);
  }

  const rt = pmrem.fromScene(envScene, 0.04);

  // Clean up temporary scene resources
  domeGeo.dispose();
  domeMat.dispose();
  planeGeo.dispose();
  envScene.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      const m = (obj as THREE.Mesh).material;
      if (Array.isArray(m)) m.forEach((mat) => mat.dispose());
      else m.dispose();
    }
  });
  pmrem.dispose();

  return rt.texture;
}
