"""
Forge3D Studio — Free Google Colab T4 GPU Backend (Optional Self-Hosted Endpoint)

Use this when public Hugging Face ZeroGPU Spaces are busy or sleeping.
1. Open Google Colab -> Runtime -> Change runtime type -> T4 GPU
2. Paste & run the setup commands below in a cell:

    !git clone https://github.com/VAST-AI-Research/TripoSR.git
    %cd TripoSR
    !pip install -q --upgrade pip
    !pip install -q torch torchvision --index-url https://download.pytorch.org/whl/cu121
    !pip install -q -r requirements.txt gradio

3. Run this script to launch a public *.gradio.live URL:
    !python forge3d_colab_backend.py

4. Copy the printed `https://xxxx.gradio.live` URL and paste it into
   Forge3D Studio -> Cloud Settings -> Custom Colab / Gradio Backend!
"""

import os
import tempfile
import torch
import gradio as gr
from PIL import Image
from tsr.system import TSR
from tsr.utils import remove_background, resize_foreground
import rembg

device = "cuda:0" if torch.cuda.is_available() else "cpu"
print(f"Loading TripoSR on {device}...")

model = TSR.from_pretrained(
    "stabilityai/TripoSR",
    config_name="config.yaml",
    weight_name="model.ckpt",
)
model.renderer.set_chunk_size(8192)
model.to(device)
rembg_session = rembg.new_session()


def generate(input_image: Image.Image, do_remove_bg: bool = True, mc_resolution: int = 256):
    if input_image is None:
        raise gr.Error("Please upload an image.")

    image = input_image.convert("RGBA")
    if do_remove_bg:
        image = remove_background(image, rembg_session)
        image = resize_foreground(image, 0.85)

    # Composite onto neutral gray background for TripoSR
    bg = Image.new("RGBA", image.size, (127, 127, 127, 255))
    image = Image.alpha_composite(bg, image).convert("RGB")

    with torch.no_grad():
        scene_codes = model([image], device=device)

    meshes = model.extract_mesh(scene_codes, has_vertex_color=True, resolution=int(mc_resolution))
    tmp_dir = tempfile.mkdtemp(prefix="forge3d_")
    glb_path = os.path.join(tmp_dir, "model.glb")
    obj_path = os.path.join(tmp_dir, "model.obj")

    meshes[0].export(glb_path)
    meshes[0].export(obj_path)
    return glb_path, obj_path


demo = gr.Interface(
    fn=generate,
    inputs=[
        gr.Image(type="pil", label="Input Image"),
        gr.Checkbox(value=True, label="Remove Background"),
        gr.Slider(128, 320, value=256, step=32, label="Mesh Resolution"),
    ],
    outputs=[
        gr.Model3D(label="GLB Model"),
        gr.File(label="OBJ Model"),
    ],
    title="Forge3D Studio — Colab T4 Backend",
    api_name="generate",
)

if __name__ == "__main__":
    demo.queue().launch(share=True, debug=False)
