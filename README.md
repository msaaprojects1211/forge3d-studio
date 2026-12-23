# Forge3D Studio — Free Cloud Image-to-3D Web App

A modern, dark-themed, responsive studio web app (inspired by Tripo AI & Meshy.ai) that converts a 2D image into a textured 3D model (`.glb` / `.obj`) completely for free — **without using your local GPU or RAM for AI inference**.

All heavy 3D mesh generation and PBR texture baking run on remote cloud GPUs via `@gradio/client` (Hugging Face ZeroGPU Spaces or your own free Google Colab T4 GPU).

---

## Features

- **Dark Glassmorphism Studio UI** (`#0f1115` with neon cyan/violet accents), responsive across desktop & mobile
- **Input & Controls (Left Sidebar)**
  - Drag-and-drop image upload (`PNG`, `JPG`, `WEBP`) with instant preview + quick sample input images
  - **Remove Background** toggle (cloud segmentation)
  - **Quality / Resolution** selector (`Draft 512px`, `Standard 1024px`, `High 2048px`)
  - **PBR Textures** toggle (`Albedo / Roughness / Metallic`)
  - **Mesh Polycount** slider (`5k` low-poly to `100k` high-poly faces)
  - **Generate 3D Model** button with live **4-stage progress tracker** (`Analyzing Image → Generating Base Mesh → Baking Textures → Finalizing GLB`) and exact Gradio queue position / ETA readout
  - Graceful fallback when free queues are busy: switch endpoint, connect Colab URL, or load a built-in textured `.glb` sample immediately
- **Interactive 3D Viewport (Center)**
  - Real-time **Three.js** rendering with `OrbitControls` (rotate, zoom, pan, turntable auto-rotate, reset camera, screenshot)
  - **View Modes**: `Textured` (PBR), `Clay` (untextured), `Wireframe`
  - **Procedural Studio HDRI Lighting** presets (`Studio`, `Cyber Neon`, `Daylight`, `Rim Dark`) — zero external `.hdr` downloads
  - Toggleable **Grid Floor** & contact shadows
- **Export & Session History (Right Sidebar)**
  - One-click **`.GLB`** download (with embedded PBR textures) for Blender / Godot / Web
  - One-click **`.OBJ`** download for SketchUp / Blender / Maya
  - Live **Model Inspector** (vertices, triangles, materials, textures, bounding box)
  - Thumbnail **Session History** gallery to reload or re-download models

---

## Cloud Backends (Zero Local GPU Load)

Configured modularly in [`src/config/apiConfig.ts`](src/config/apiConfig.ts):

| Provider | Space / Target | Formats | Notes |
| --- | --- | --- | --- |
| **TRELLIS (PBR)** | `trellis-community/TRELLIS` | `.glb` | Best PBR textures (ZeroGPU) |
| **InstantMesh** | `TencentARC/InstantMesh` | `.glb`, `.obj` | Native GLB + OBJ multi-view output (ZeroGPU) |
| **TripoSG** | `VAST-AI/TripoSG` | `.glb` | Sharp geometry + optional texture pass (ZeroGPU) |
| **TripoSR** | `Pheerakarn/TripoSR` (switchable mirror) | `.glb`, `.obj` | Fast mirror (official `stabilityai/TripoSR` currently has runtime errors) |
| **Custom Colab / Gradio** | `https://xxxx.gradio.live` | `.glb`, `.obj` | Queue-free on your own free **Colab T4 GPU** |

### Option A: Use Public Hugging Face Spaces (Zero Setup)
Just open the app, upload an image, and click **Generate 3D Model**. You can optionally add a free Hugging Face token (`hf_...`) in **Cloud Settings** for extra ZeroGPU quota priority.

### Option B: Connect Your Own Free Google Colab T4 GPU (Queue-Free)
1. Open Google Colab → **Runtime → Change runtime type → T4 GPU**.
2. Run:
   ```bash
   !git clone https://github.com/VAST-AI-Research/TripoSR.git
   %cd TripoSR
   !pip install -q --upgrade pip
   !pip install -q torch torchvision --index-url https://download.pytorch.org/whl/cu121
   !pip install -q -r requirements.txt gradio
   ```
3. Upload and run [`colab/forge3d_colab_backend.py`](colab/forge3d_colab_backend.py):
   ```bash
   !python forge3d_colab_backend.py
   ```
4. Copy the printed `https://xxxx.gradio.live` link and paste it into **Forge3D Studio → Cloud Settings → Custom Colab / Gradio**.

---

## Run Locally (Lightweight Frontend Only)

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

To create a production build:

```bash
npm run build
npm run preview
```

---

## Free Deployment

### Deploy to Vercel (Recommended)
1. Push this folder to a GitHub repository.
2. Go to [vercel.com](https://vercel.com), click **Add New → Project**, and import your repo.
3. Vercel automatically detects Vite (`npm run build`, output `dist`) via [`vercel.json`](vercel.json).
4. Click **Deploy** — live in ~30 seconds.

### Deploy to GitHub Pages
`vite.config.ts` already sets `base: './'` so static assets work from any subpath.
1. Run `npm run build`.
2. Deploy the `dist/` folder via GitHub Actions (`actions/deploy-pages`) or `gh-pages`:
   ```bash
   npm install -D gh-pages
   npx gh-pages -d dist
   ```
3. Enable **Settings → Pages → Source: `gh-pages` branch** in your repository.

---

## Importing Exports into Blender & SketchUp

- **Blender:** `File → Import → glTF 2.0 (.glb/.gltf)` to keep full PBR materials & embedded textures.
- **SketchUp:** `File → Import` and select `.obj` (or use a free glTF importer extension for `.glb`).
