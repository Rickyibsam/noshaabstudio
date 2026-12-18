"""Free-first Kaggle GPU text-to-video prototype for Noshaab Studio.

Run only inside a Kaggle Notebook after selecting a GPU accelerator.
This is an experimental inference worker, not a persistent production API.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import subprocess
import sys
from pathlib import Path


MODEL_ID = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate a short video with the open Wan 1.3B model.")
    parser.add_argument("--prompt", default=os.getenv("NOSHAAB_PROMPT", ""), help="Single video scene prompt.")
    parser.add_argument("--shots-json", default="", help="Optional JSON file containing an array of {title, prompt} scenes.")
    parser.add_argument("--negative-prompt", default="blurry, distorted, low quality, watermark, text, logo")
    parser.add_argument("--output", default="/kaggle/working/noshaabstudio-output.mp4")
    parser.add_argument("--frames", type=int, default=49)
    parser.add_argument("--height", type=int, default=480)
    parser.add_argument("--width", type=int, default=832)
    parser.add_argument("--steps", type=int, default=30)
    parser.add_argument("--fps", type=int, default=16)
    parser.add_argument("--seed", type=int, default=42)
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    if not os.getenv("KAGGLE_KERNEL_RUN_TYPE"):
        raise SystemExit("Run this worker inside a Kaggle Notebook runtime.")
    shots = []
    if args.shots_json:
        try:
            storyboard = json.loads(Path(args.shots_json).read_text(encoding="utf-8"))
            shots = storyboard.get("scenes") if isinstance(storyboard, dict) else storyboard
        except Exception as exc:
            raise SystemExit("Could not read --shots-json: " + type(exc).__name__)
        if not isinstance(shots, list) or not 1 <= len(shots) <= 12:
            raise SystemExit("--shots-json must contain an array of 1 to 12 scenes.")
        if any(not isinstance(item, dict) or not isinstance(item.get("prompt"), str) or not item["prompt"].strip() for item in shots):
            raise SystemExit("Every scene must be an object with a non-empty prompt.")
    else:
        if not args.prompt.strip():
            raise SystemExit("Provide --prompt, --shots-json, or set NOSHAAB_PROMPT.")
        shots = [{"title": "Scene 1", "prompt": args.prompt.strip()}]
    if args.frames < 9 or args.frames > 81 or (args.frames - 1) % 4:
        raise SystemExit("--frames must be 9–81 and follow the model's 4n+1 frame rule.")
    if args.height < 256 or args.width < 256 or args.height > 480 or args.width > 832 or args.height % 16 or args.width % 16:
        raise SystemExit("For the free-GPU prototype use dimensions from 256x256 up to 480x832, divisible by 16.")
    if args.steps < 10 or args.steps > 50:
        raise SystemExit("--steps must be between 10 and 50.")
    if args.fps < 8 or args.fps > 30:
        raise SystemExit("--fps must be between 8 and 30.")

    import torch
    from diffusers import WanPipeline
    from diffusers.utils import export_to_video

    if not torch.cuda.is_available():
        raise SystemExit("No CUDA GPU is available. Enable GPU in Kaggle Notebook settings.")

    device_name = torch.cuda.get_device_name(0)
    vram_gb = round(torch.cuda.get_device_properties(0).total_memory / (1024 ** 3), 2)
    print(json.dumps({
        "stage": "runtime_ready",
        "python": sys.version.split()[0],
        "platform": platform.platform(),
        "gpu": device_name,
        "vram_gb": vram_gb,
        "model": MODEL_ID,
    }, indent=2))

    print("Loading open model weights. First run may take time and uses Kaggle notebook storage.")
    pipe = WanPipeline.from_pretrained(MODEL_ID, torch_dtype=torch.float16)
    # CPU offload reduces peak VRAM use on free-tier T4-class GPUs.
    if hasattr(pipe, "enable_model_cpu_offload"):
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    if hasattr(pipe, "enable_vae_tiling"):
        pipe.enable_vae_tiling()

    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    shot_dir = output.parent / (output.stem + "_shots")
    shot_dir.mkdir(parents=True, exist_ok=True)
    clip_paths = []
    total_frames = 0

    for index, shot in enumerate(shots, start=1):
        title = str(shot.get("title") or f"Scene {index}")[:100]
        prompt = shot["prompt"].strip()
        print(f"Generating {index}/{len(shots)}: {title}")
        shot_generator = torch.Generator(device="cuda").manual_seed(args.seed + index - 1)
        result = pipe(
            prompt=prompt,
            negative_prompt=args.negative_prompt,
            height=args.height,
            width=args.width,
            num_frames=args.frames,
            num_inference_steps=args.steps,
            guidance_scale=5.0,
            generator=shot_generator,
        )
        frames = result.frames[0]
        total_frames += len(frames)
        clip_path = shot_dir / f"scene_{index:02d}.mp4"
        export_to_video(frames, str(clip_path), fps=args.fps)
        if not clip_path.exists() or clip_path.stat().st_size == 0:
            raise RuntimeError(f"Video exporter failed for scene {index}.")
        clip_paths.append(clip_path)
        del result, frames
        if torch.cuda.is_available():
            torch.cuda.empty_cache()

    if len(clip_paths) == 1:
        clip_paths[0].replace(output)
    else:
        import imageio_ffmpeg
        concat_file = shot_dir / "concat.txt"
        concat_file.write_text(
            "".join(f"file '{path.as_posix()}'\n" for path in clip_paths),
            encoding="utf-8",
        )
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        subprocess.run([
            ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(output)
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)

    if not output.exists() or output.stat().st_size == 0:
        raise RuntimeError("The final video was not created.")
    print(json.dumps({
        "status": "video_generated",
        "output": str(output),
        "size_bytes": output.stat().st_size,
        "scene_count": len(clip_paths),
        "duration_seconds": round(total_frames / args.fps, 2),
        "frames": total_frames,
        "fps": args.fps,
        "model": MODEL_ID,
        "gpu": device_name,
        "note": "Experimental output. Review quality and licensing before commercial use.",
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
