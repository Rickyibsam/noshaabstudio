# Noshaab Studio — Kaggle video engine prototype

This is the first **actual open-model inference prototype** for the Studio's own video-engine work. It uses the public Wan 2.1 T2V 1.3B Diffusers checkpoint inside a user-started Kaggle Notebook.

## What it does

- Runs a real text-to-video diffusion pipeline on a Kaggle GPU.
- Produces a short MP4 in `/kaggle/working/`.
- Uses CPU model offload and VAE tiling when supported to reduce peak VRAM.
- Does not use Seedance, Monipix, paid GPU APIs, or the Studio's social OAuth credentials.
- Does not expose or require `KAGGLE_API_TOKEN` inside the notebook.

## Run it in Kaggle

1. Open [Kaggle Notebooks](https://www.kaggle.com/code) and create a notebook.
2. Select a GPU accelerator if your free quota and availability allow it.
3. Enable Internet in notebook settings so the public model weights and Python packages can be fetched.
4. For the simplest setup, import `kaggle/noshaabstudio_wan_t2v.ipynb` into Kaggle as a notebook. It already contains the setup, GPU check, prompt field, model load, generation and MP4 export cells. Alternatively, upload `kaggle/wan_video_engine.py` as a notebook input.
5. If using the standalone worker, install dependencies in a cell:

   ```python
   !pip install -q "diffusers>=0.32.2" "transformers>=4.46.0" accelerate sentencepiece ftfy "imageio[ffmpeg]" imageio-ffmpeg
   ```

6. Run the script with a short prompt:

   ```python
   !python /kaggle/input/YOUR_DATASET/wan_video_engine.py --prompt "A cinematic wide shot of a peaceful green valley at sunrise, soft mist drifting between hills, slow camera movement" --frames 49 --steps 30
   ```

7. Download `/kaggle/working/noshaabstudio-output.mp4` from the notebook Output panel.

The standalone worker also supports multi-scene storyboards: prepare a JSON array with 1–12 `{title, prompt}` entries (see `kaggle/sample_storyboard.json`) and run `python kaggle/wan_video_engine.py --shots-json /path/to/storyboard.json`. It generates one clip per scene and joins them into one MP4. Generation time and GPU quota grow with the number of scenes.

## Free-tier constraints

- Kaggle GPU availability, session length, and weekly quota are controlled by Kaggle and can change.
- The first run downloads model weights and can take substantial time and notebook disk space.
- A 1.3B diffusion model may still run out of memory or be slow on some free GPU allocations. If that happens, reduce frames/steps first; do not upgrade or buy credits.
- Kaggle notebooks are temporary interactive compute, **not** a persistent production inference endpoint. The Studio cannot promise automatic generation from the web app until a secure job handoff and durable worker runtime exist.

## Model and commercial-use review

The selected Diffusers checkpoint is listed as Apache-2.0 on its [official Hugging Face model card](https://huggingface.co/Wan-AI/Wan2.1-T2V-1.3B-Diffusers). Review the license text, attribution requirements, model-card usage conditions, and third-party asset rights before offering generated clips commercially. This prototype does not certify generated content or grant rights to third-party assets in prompts.

## Next engineering stages

1. Verify API token authentication from the Studio Settings page.
2. Run the GPU smoke test, then this small model inference test.
3. Evaluate output quality, VRAM, latency, and actual Kaggle free quota.
4. Design a secure job handoff and durable output storage only after the runtime is proven.
5. Integrate status, progress, cancellation, and asset library in the Studio UI.
