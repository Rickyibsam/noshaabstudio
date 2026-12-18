"""Free-first Kaggle GPU text-to-video prototype for Noshaab Studio.

Run only inside a Kaggle Notebook after selecting a GPU accelerator.
This is an experimental inference worker, not a persistent production API.
"""
from __future__ import annotations

import argparse
import json
import os
import platform
import sys
from pathlib import Path


MODEL_ID = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Generate a short video with the open Wan 1.3B model.")
    parser.add_argument("--prompt", default=os.getenv("NOSHAAB_PROMPT", ""), help="Video scene prompt.")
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
    if not args.prompt.strip():
        raise SystemExit("Provide --prompt or set NOSHAAB_PROMPT.")
    if args.frames < 9 or args.frames > 81:
        raise SystemExit("--frames must be between 9 and 81 for this prototype.")
    if args.height > 480 or args.width > 832 or args.height % 16 or args.width % 16:
        raise SystemExit("For the free-GPU prototype use dimensions up to 480x832, divisible by 16.")
    if args.steps < 10 or args.steps > 50:
        raise SystemExit("--steps must be between 10 and 50.")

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

    generator = torch.Generator(device="cuda").manual_seed(args.seed)
    print("Loading open model weights. First run may take time and uses Kaggle notebook storage.")
    pipe = WanPipeline.from_pretrained(MODEL_ID, torch_dtype=torch.float16)
    # CPU offload reduces peak VRAM use on free-tier T4-class GPUs.
    if hasattr(pipe, "enable_model_cpu_offload"):
        pipe.enable_model_cpu_offload()
    else:
        pipe.to("cuda")
    if hasattr(pipe, "enable_vae_tiling"):
        pipe.enable_vae_tiling()

    print("Generating video…")
    result = pipe(
        prompt=args.prompt.strip(),
        negative_prompt=args.negative_prompt,
        height=args.height,
        width=args.width,
        num_frames=args.frames,
        num_inference_steps=args.steps,
        guidance_scale=5.0,
        generator=generator,
    )
    frames = result.frames[0]
    output = Path(args.output)
    output.parent.mkdir(parents=True, exist_ok=True)
    export_to_video(frames, str(output), fps=args.fps)
    if not output.exists() or output.stat().st_size == 0:
        raise RuntimeError("The video exporter did not create a valid output file.")

    print(json.dumps({
        "status": "video_generated",
        "output": str(output),
        "size_bytes": output.stat().st_size,
        "duration_seconds": round(len(frames) / args.fps, 2),
        "frames": len(frames),
        "fps": args.fps,
        "model": MODEL_ID,
        "gpu": device_name,
        "note": "Experimental output. Review quality and licensing before commercial use.",
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
