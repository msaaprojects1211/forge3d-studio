import * as THREE from 'three';
import { computeMeshStats, exportObjectToGLB, exportObjectToOBJ } from './exporters';
import type { GeneratedModel, GenerationSettings } from '../types';

export interface SampleModelDefinition {
  id: 'drone' | 'vase' | 'helmet';
  name: string;
  subtitle: string;
  accent: string;
  build: () => THREE.Group;
  drawPreview: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
}

function createCanvasTexture(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  colorSpace: THREE.ColorSpace = THREE.NoColorSpace,
  repeat = 1
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.needsUpdate = true;
  return tex;
}

function buildCarbonTextures() {
  const albedo = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#1b202b';
      ctx.fillRect(0, 0, s, s);
      const step = 16;
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          const even = ((x + y) / step) % 2 === 0;
          ctx.fillStyle = even ? '#262d3d' : '#141821';
          ctx.fillRect(x, y, step - 1, step - 1);
          ctx.fillStyle = even ? 'rgba(148,163,184,0.12)' : 'rgba(34,211,238,0.05)';
          ctx.fillRect(x + 1, y + 1, step - 3, 4);
        }
      }
    },
    THREE.SRGBColorSpace,
    3
  );
  const roughness = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#555555';
      ctx.fillRect(0, 0, s, s);
      const step = 16;
      for (let y = 0; y < s; y += step) {
        for (let x = 0; x < s; x += step) {
          const even = ((x + y) / step) % 2 === 0;
          ctx.fillStyle = even ? '#4a4a4a' : '#7a7a7a';
          ctx.fillRect(x, y, step - 1, step - 1);
        }
      }
    },
    THREE.NoColorSpace,
    3
  );
  return { albedo, roughness };
}

function buildCeramicTextures() {
  const albedo = createCanvasTexture(
    512,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, '#d9f0f4');
      grad.addColorStop(0.25, '#2b9cb5');
      grad.addColorStop(0.52, '#134e6f');
      grad.addColorStop(0.76, '#1f6f8b');
      grad.addColorStop(1.0, '#c8a98a');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);

      // Subtle stoneware horizontal rings & speckles
      for (let i = 0; i < 65; i++) {
        const y = (i / 65) * s;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.06)' : 'rgba(10,20,30,0.08)';
        ctx.fillRect(0, y, s, 2 + (i % 3));
      }
      for (let i = 0; i < 900; i++) {
        const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
        const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(15,23,42,0.14)';
        ctx.fillRect(Math.abs(x) * s, Math.abs(y) * s, 2, 2);
      }
    },
    THREE.SRGBColorSpace,
    1
  );
  const roughness = createCanvasTexture(
    256,
    (ctx, s) => {
      const grad = ctx.createLinearGradient(0, 0, 0, s);
      grad.addColorStop(0.0, '#303030');
      grad.addColorStop(0.72, '#404040');
      grad.addColorStop(0.88, '#c8c8c8');
      grad.addColorStop(1.0, '#dcdcdc');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, s, s);
    },
    THREE.NoColorSpace,
    1
  );
  return { albedo, roughness };
}

function buildBrushedMetalTextures(baseHex: string, stripeHex: string) {
  const albedo = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < s; y += 2) {
        ctx.fillStyle = y % 4 === 0 ? stripeHex : 'rgba(0,0,0,0.06)';
        ctx.fillRect(0, y, s, 1);
      }
      // Panel seam accent
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(8, 8, s - 16, s - 16);
    },
    THREE.SRGBColorSpace,
    1
  );
  const metalness = createCanvasTexture(
    256,
    (ctx, s) => {
      ctx.fillStyle = '#dadada';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#555555';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, s - 16, s - 16);
    },
    THREE.NoColorSpace,
    1
  );
  return { albedo, metalness };
}

function buildDroneCore(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'AeroDrone_Core';

  const carbon = buildCarbonTextures();
  const titanium = buildBrushedMetalTextures('#7c8aa0', 'rgba(255,255,255,0.09)');

  const bodyMat = new THREE.MeshStandardMaterial({
    map: carbon.albedo,
    roughnessMap: carbon.roughness,
    metalness: 0.45,
    roughness: 0.52,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    map: titanium.albedo,
    metalnessMap: titanium.metalness,
    metalness: 0.85,
    roughness: 0.28,
  });

  const glowMat = new THREE.MeshStandardMaterial({
    color: '#22d3ee',
    emissive: '#06b6d4',
    emissiveIntensity: 1.8,
    roughness: 0.15,
    metalness: 0.1,
  });

  const violetGlowMat = new THREE.MeshStandardMaterial({
    color: '#a78bfa',
    emissive: '#7c3aed',
    emissiveIntensity: 1.2,
    roughness: 0.2,
    metalness: 0.2,
  });

  // Central sphere core
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 36), bodyMat);
  core.castShadow = true;
  core.receiveShadow = true;
  group.add(core);

  // Outer gyro ring
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 24, 64), metalMat);
  outerRing.rotation.x = Math.PI / 2;
  group.add(outerRing);

  // Inner angled energy ring
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.032, 16, 64), glowMat);
  innerRing.rotation.x = Math.PI / 2.8;
  innerRing.rotation.y = Math.PI / 6;
  group.add(innerRing);

  // Front optic bezel & glowing lens
  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.22, 32), metalMat);
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, 0.04, 0.56);
  group.add(bezel);

  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.21, 32, 24), glowMat);
  lens.scale.set(1, 1, 0.55);
  lens.position.set(0, 0.04, 0.63);
  group.add(lens);

  // Rear sensor vent
  const rear = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 24), violetGlowMat);
  rear.rotation.x = Math.PI / 2;
  rear.position.set(0, 0.04, -0.56);
  group.add(rear);

  // 4 thruster pods + struts
  const angles = [Math.PI / 4, (3 * Math.PI) / 4, (5 * Math.PI) / 4, (7 * Math.PI) / 4];
  angles.forEach((a) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.72), metalMat);
    arm.position.set(Math.cos(a) * 0.68, 0, Math.sin(a) * 0.68);
    arm.rotation.y = -a + Math.PI / 2;
    group.add(arm);

    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.26, 24), bodyMat);
    pod.position.set(Math.cos(a) * 0.96, 0, Math.sin(a) * 0.96);
    group.add(pod);

    const thrusterGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.06, 24), glowMat);
    thrusterGlow.position.set(Math.cos(a) * 0.96, -0.14, Math.sin(a) * 0.96);
    group.add(thrusterGlow);

    const cap = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 12, 28), metalMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(Math.cos(a) * 0.96, 0.13, Math.sin(a) * 0.96);
    group.add(cap);
  });

  // Top fin antenna
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.26, 0.42), metalMat);
  fin.position.set(0, 0.64, -0.12);
  group.add(fin);

  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.045, 16, 16), violetGlowMat);
  beacon.position.set(0, 0.79, -0.26);
  group.add(beacon);

  return group;
}

function buildAetherVase(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Aether_Ceramic_Vase';

  const ceramic = buildCeramicTextures();
  const gold = buildBrushedMetalTextures('#e0b86d', 'rgba(255,248,220,0.16)');

  const profile: THREE.Vector2[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = t * 1.9 - 0.95;
    let r = 0.28 + Math.sin(t * Math.PI) * 0.42;
    // Sculptural waist & flared rim
    r -= Math.exp(-Math.pow((t - 0.78) / 0.11, 2)) * 0.16;
    if (t > 0.86) r += (t - 0.86) * 0.95;
    // Soft decorative ribs
    r += Math.sin(t * Math.PI * 16) * 0.012 * Math.sin(t * Math.PI);
    profile.push(new THREE.Vector2(Math.max(0.05, r), y));
  }

  const vaseGeo = new THREE.LatheGeometry(profile, 64);
  vaseGeo.computeVertexNormals();
  const vaseMat = new THREE.MeshStandardMaterial({
    map: ceramic.albedo,
    roughnessMap: ceramic.roughness,
    metalness: 0.08,
    roughness: 0.42,
    side: THREE.DoubleSide,
  });

  const vase = new THREE.Mesh(vaseGeo, vaseMat);
  vase.castShadow = true;
  vase.receiveShadow = true;
  group.add(vase);

  const goldMat = new THREE.MeshStandardMaterial({
    map: gold.albedo,
    metalnessMap: gold.metalness,
    metalness: 0.92,
    roughness: 0.22,
  });

  // Gold collar & base ring
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.032, 20, 64), goldMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.94;
  group.add(rim);

  const waistRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.024, 16, 64), goldMat);
  waistRing.rotation.x = Math.PI / 2;
  waistRing.position.y = 0.52;
  group.add(waistRing);

  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.09, 48), goldMat);
  foot.position.y = -0.96;
  group.add(foot);

  return group;
}

function buildMechaHelm(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Cyber_Mecha_Helm';

  const armor = buildBrushedMetalTextures('#31384a', 'rgba(148,163,184,0.12)');
  const trim = buildBrushedMetalTextures('#8b5cf6', 'rgba(255,255,255,0.15)');

  const armorMat = new THREE.MeshStandardMaterial({
    map: armor.albedo,
    metalnessMap: armor.metalness,
    metalness: 0.72,
    roughness: 0.36,
  });

  const trimMat = new THREE.MeshStandardMaterial({
    map: trim.albedo,
    metalness: 0.8,
    roughness: 0.28,
  });

  const visorMat = new THREE.MeshStandardMaterial({
    color: '#06b6d4',
    emissive: '#0891b2',
    emissiveIntensity: 1.5,
    metalness: 0.9,
    roughness: 0.08,
  });

  // Main cranium shell
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.68, 36, 28), armorMat);
  cranium.scale.set(0.92, 1.06, 1.04);
  group.add(cranium);

  // Jaw guard
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.42, 0.64), armorMat);
  jaw.position.set(0, -0.34, 0.24);
  jaw.rotation.x = 0.14;
  group.add(jaw);

  // Chin plate
  const chin = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.36), trimMat);
  chin.position.set(0, -0.49, 0.51);
  group.add(chin);

  // Curved visor
  const visor = new THREE.Mesh(
    new THREE.SphereGeometry(0.64, 32, 20, -Math.PI / 3.1, (2 * Math.PI) / 3.1, Math.PI / 2.6, Math.PI / 4.2),
    visorMat
  );
  visor.scale.set(0.94, 1.02, 1.08);
  visor.position.set(0, 0.02, 0.07);
  group.add(visor);

  // Brow ridge
  const brow = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.12, 0.38), trimMat);
  brow.position.set(0, 0.26, 0.48);
  brow.rotation.x = 0.25;
  group.add(brow);

  // Top crest
  const crest = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 1.05), trimMat);
  crest.position.set(0, 0.68, -0.04);
  crest.rotation.x = -0.1;
  group.add(crest);

  // Side ear pods & antennae
  [-1, 1].forEach((side) => {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.16, 20), armorMat);
    pod.rotation.z = Math.PI / 2;
    pod.position.set(side * 0.64, -0.05, -0.02);
    group.add(pod);

    const earGlow = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.02, 12, 28), visorMat);
    earGlow.rotation.y = Math.PI / 2;
    earGlow.position.set(side * 0.72, -0.05, -0.02);
    group.add(earGlow);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.035, 0.56, 12), trimMat);
    antenna.position.set(side * 0.69, 0.36, -0.18);
    antenna.rotation.x = -0.38;
    antenna.rotation.z = side * -0.12;
    group.add(antenna);
  });

  // Neck collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.22, 32), armorMat);
  collar.position.set(0, -0.68, -0.04);
  group.add(collar);

  return group;
}

export const SAMPLE_MODELS: SampleModelDefinition[] = [
  {
    id: 'drone',
    name: 'AeroDrone Core',
    subtitle: 'PBR Carbon + Titanium',
    accent: '#22d3ee',
    build: buildDroneCore,
    drawPreview: (ctx, w, h) => {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, '#163547');
      bg.addColorStop(1, '#0b0e14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      // Outer ring
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w * 0.32, h * 0.14, 0, 0, Math.PI * 2);
      ctx.stroke();
      // Sphere body
      const sp = ctx.createRadialGradient(w * 0.45, h * 0.42, 6, w / 2, h / 2, w * 0.22);
      sp.addColorStop(0, '#475569');
      sp.addColorStop(1, '#111827');
      ctx.fillStyle = sp;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.21, 0, Math.PI * 2);
      ctx.fill();
      // Cyan lens
      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, w * 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    },
  },
  {
    id: 'vase',
    name: 'Aether Vase',
    subtitle: 'Glazed Ceramic + Gold',
    accent: '#14b8a6',
    build: buildAetherVase,
    drawPreview: (ctx, w, h) => {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, '#133a44');
      bg.addColorStop(1, '#0b0e14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      const vg = ctx.createLinearGradient(0, h * 0.18, 0, h * 0.85);
      vg.addColorStop(0, '#d9f0f4');
      vg.addColorStop(0.35, '#2b9cb5');
      vg.addColorStop(0.7, '#134e6f');
      vg.addColorStop(1, '#c8a98a');
      ctx.fillStyle = vg;
      ctx.beginPath();
      ctx.moveTo(w * 0.36, h * 0.22);
      ctx.bezierCurveTo(w * 0.45, h * 0.36, w * 0.16, h * 0.55, w * 0.34, h * 0.84);
      ctx.lineTo(w * 0.66, h * 0.84);
      ctx.bezierCurveTo(w * 0.84, h * 0.55, w * 0.55, h * 0.36, w * 0.64, h * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e0b86d';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.ellipse(w / 2, h * 0.22, w * 0.15, h * 0.035, 0, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  {
    id: 'helmet',
    name: 'Mecha Helm',
    subtitle: 'Anodized Alloy + Visor',
    accent: '#a78bfa',
    build: buildMechaHelm,
    drawPreview: (ctx, w, h) => {
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, '#2c1f4a');
      bg.addColorStop(1, '#0b0e14');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#31384a';
      ctx.beginPath();
      ctx.arc(w / 2, h * 0.48, w * 0.25, Math.PI, 0);
      ctx.lineTo(w * 0.72, h * 0.72);
      ctx.lineTo(w * 0.5, h * 0.82);
      ctx.lineTo(w * 0.28, h * 0.72);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#22d3ee';
      ctx.shadowColor = '#22d3ee';
      ctx.shadowBlur = 16;
      ctx.fillRect(w * 0.31, h * 0.48, w * 0.38, h * 0.11);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#8b5cf6';
      ctx.fillRect(w * 0.46, h * 0.18, w * 0.08, h * 0.22);
    },
  },
];

export function renderSamplePreviewDataUrl(id: SampleModelDefinition['id'], size = 256): string {
  const def = SAMPLE_MODELS.find((m) => m.id === id) ?? SAMPLE_MODELS[0];
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  def.drawPreview(ctx, size, size);
  return canvas.toDataURL('image/png');
}

export async function dataUrlToFile(dataUrl: string, filename: string): Promise<File> {
  const res = await fetch(dataUrl);
  const blob = await res.blob();
  return new File([blob], filename, { type: blob.type || 'image/png' });
}

/**
 * Generates a real, downloadable PBR-textured .GLB and .OBJ asset for immediate testing
 * of the 3D viewport, lighting presets, view modes, and Blender/SketchUp export pipeline.
 */
export async function buildSampleGeneratedModel(
  id: SampleModelDefinition['id'],
  settings: GenerationSettings
): Promise<GeneratedModel> {
  const def = SAMPLE_MODELS.find((m) => m.id === id) ?? SAMPLE_MODELS[0];
  const group = def.build();
  const glbBlob = await exportObjectToGLB(group);
  const objBlob = exportObjectToOBJ(group);
  const stats = computeMeshStats(group);
  const preview = renderSamplePreviewDataUrl(def.id, 320);

  // Dispose temporary geometry/textures after export
  group.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      m.geometry.dispose();
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      mats.forEach((mat) => {
        const std = mat as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        mat.dispose();
      });
    }
  });

  return {
    id: `sample-${def.id}-${Date.now()}`,
    name: def.name,
    createdAt: Date.now(),
    source: 'Sample PBR Asset',
    sourceId: 'sample',
    format: 'glb',
    glbUrl: URL.createObjectURL(glbBlob),
    glbBlob,
    objUrl: URL.createObjectURL(objBlob),
    objBlob,
    fileSizeBytes: glbBlob.size,
    thumbnailDataUrl: preview,
    inputPreviewUrl: preview,
    settings: { ...settings },
    stats,
    isSample: true,
  };
}
