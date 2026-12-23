import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import type { MeshStats } from '../types';

/**
 * Exports a Three.js Object3D (with embedded PBR textures & materials) into a binary .glb Blob.
 */
export function exportObjectToGLB(object: THREE.Object3D): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const exporter = new GLTFExporter();
    exporter.parse(
      object,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(new Blob([result], { type: 'model/gltf-binary' }));
        } else {
          const json = JSON.stringify(result);
          resolve(new Blob([json], { type: 'model/gltf+json' }));
        }
      },
      (error) => {
        reject(error instanceof Error ? error : new Error(String(error)));
      },
      { binary: true, onlyVisible: true, embedImages: true }
    );
  });
}

/**
 * Exports a Three.js Object3D into a standard Wavefront .obj Blob (compatible with Blender & SketchUp).
 */
export function exportObjectToOBJ(object: THREE.Object3D): Blob {
  const exporter = new OBJExporter();
  const objText = exporter.parse(object);
  const header = `# Exported from Forge3D Studio\n# Ready for Blender / SketchUp import\n`;
  return new Blob([header + objText], { type: 'text/plain;charset=utf-8' });
}

export function triggerDownload(urlOrBlob: string | Blob, filename: string): void {
  const isBlob = urlOrBlob instanceof Blob;
  const href = isBlob ? URL.createObjectURL(urlOrBlob) : urlOrBlob;
  const link = document.createElement('a');
  link.href = href;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (isBlob) {
    window.setTimeout(() => URL.revokeObjectURL(href), 2500);
  }
}

export function computeMeshStats(root: THREE.Object3D): MeshStats {
  let vertices = 0;
  let triangles = 0;
  let meshes = 0;
  const materials = new Set<THREE.Material>();
  let hasTextures = false;

  root.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      const mesh = child as THREE.Mesh;
      meshes += 1;
      const geo = mesh.geometry;
      if (geo) {
        const pos = geo.getAttribute('position');
        if (pos) vertices += pos.count;
        if (geo.index) {
          triangles += Math.round(geo.index.count / 3);
        } else if (pos) {
          triangles += Math.round(pos.count / 3);
        }
      }
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (!m) continue;
        materials.add(m);
        const std = m as THREE.MeshStandardMaterial;
        if (std.map || std.normalMap || std.roughnessMap || std.metalnessMap || std.emissiveMap) {
          hasTextures = true;
        }
      }
    }
  });

  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  if (!box.isEmpty()) {
    box.getSize(size);
  }

  return {
    vertices,
    triangles,
    meshes,
    materials: materials.size,
    hasTextures,
    dimensions: {
      x: Number(size.x.toFixed(2)),
      y: Number(size.y.toFixed(2)),
      z: Number(size.z.toFixed(2)),
    },
  };
}

export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

export function sanitizeFilename(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'forge3d-model'
  );
}
