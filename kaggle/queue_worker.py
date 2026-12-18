"""Noshaab Studio Kaggle queue worker.

Run in a Kaggle GPU notebook. Configure Kaggle Secrets:
  NOSHAAB_WORKER_TOKEN = the same secret configured on the Render API service.
No token is stored in this repository or notebook source.
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

import requests

API_BASE = os.getenv("NOSHAAB_API_URL", "https://noshaabstudio-api.onrender.com").rstrip("/")
SUPPORTED = {"visuals", "long_video", "shorts"}


def get_worker_token() -> str:
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret("NOSHAAB_WORKER_TOKEN")
    except Exception as exc:
        raise RuntimeError("Add NOSHAAB_WORKER_TOKEN in Kaggle Notebook Secrets before running.") from exc
    if not token:
        raise RuntimeError("Kaggle Secret NOSHAAB_WORKER_TOKEN is empty.")
    return token


class StudioWorker:
    def __init__(self, token: str):
        self.session = requests.Session()
        self.session.headers.update({"Authorization": f"Bearer {token}", "Content-Type": "application/json"})

    def post(self, path: str, payload: dict | None = None, timeout: int = 60) -> dict:
        response = self.session.post(API_BASE + path, json=payload or {}, timeout=timeout)
        response.raise_for_status()
        return response.json()

    def claim(self) -> dict | None:
        return self.post("/internal/production/jobs/claim").get("job")

    def progress(self, job_id: str, status: str, percent: int, error: str | None = None) -> None:
        body = {"status": status, "progress": percent}
        if error:
            body["error_message"] = error[:900]
        self.post(f"/internal/production/jobs/{job_id}/progress", body)

    @staticmethod
    def prompt_for(job: dict) -> str:
        script = str(job.get("script") or "").strip()
        # The first screenplay paragraphs provide context; keep prompts bounded.
        script = re.sub(r"\\s+", " ", script)[:1800]
        title = str(job.get("title") or "Original cinematic scene")[:140]
        language = str(job.get("language") or "en")
        return (
            f"Cinematic video for the original story titled {title}. "
            f"Story context: {script}. "
            "Create a coherent visual scene, expressive natural movement, cinematic composition, "
            "consistent characters, detailed environment, realistic lighting. "
            f"Story language metadata: {language}. Do not render written words, subtitles, logos or watermarks."
        )

    def generate(self, job: dict) -> Path:
        import torch
        from diffusers import WanPipeline
        from diffusers.utils import export_to_video

        if not torch.cuda.is_available():
            raise RuntimeError("Kaggle GPU is unavailable. Enable a GPU accelerator and restart the notebook.")
        gpu = torch.cuda.get_device_name(0)
        print(f"GPU ready: {gpu}")
        self.progress(job["id"], "running", 8)
        model_id = "Wan-AI/Wan2.1-T2V-1.3B-Diffusers"
        pipe = WanPipeline.from_pretrained(model_id, torch_dtype=torch.float16)
        if hasattr(pipe, "enable_model_cpu_offload"):
            pipe.enable_model_cpu_offload()
        else:
            pipe.to("cuda")
        if hasattr(pipe, "enable_vae_tiling"):
            pipe.enable_vae_tiling()
        self.progress(job["id"], "running", 18)
        prompt = self.prompt_for(job)
        generator = torch.Generator(device="cuda").manual_seed(42)
        result = pipe(
            prompt=prompt,
            negative_prompt="blurry, distorted, low quality, watermark, text, logo, malformed",
            height=480,
            width=832,
            num_frames=49,
            num_inference_steps=25,
            guidance_scale=5.0,
            generator=generator,
        )
        self.progress(job["id"], "running", 90)
        output_dir = Path("/kaggle/working/noshaabstudio")
        output_dir.mkdir(parents=True, exist_ok=True)
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        output = output_dir / f"{safe_id}.mp4"
        export_to_video(result.frames[0], str(output), fps=16)
        del result, pipe
        torch.cuda.empty_cache()
        if not output.exists() or output.stat().st_size < 1024:
            raise RuntimeError("Video render did not produce a valid MP4 file.")
        print(json.dumps({"job_id": job["id"], "output": str(output), "bytes": output.stat().st_size, "gpu": gpu}))
        return output

    def run_once(self) -> bool:
        job = self.claim()
        if not job:
            print("Queue is empty. No supported jobs are waiting.")
            return False
        print(f"Claimed {job['job_type']} job {job['id']} — {job.get('title','Untitled')}")
        try:
            if job["job_type"] not in SUPPORTED:
                raise RuntimeError("This Kaggle worker does not support this job type.")
            output = self.generate(job)
            self.progress(job["id"], "completed", 100)
            print(f"Completed. Video saved in Kaggle output: {output}")
        except Exception as exc:
            message = f"{type(exc).__name__}: {exc}"
            print("Job failed:", message)
            try:
                self.progress(job["id"], "failed", 0, message)
            except Exception as update_exc:
                print("Could not report failure to Studio:", update_exc)
        return True


def main() -> None:
    token = get_worker_token()
    worker = StudioWorker(token)
    max_jobs = int(os.getenv("NOSHAAB_MAX_JOBS", "2"))
    processed = 0
    while processed < max_jobs:
        if not worker.run_once():
            break
        processed += 1
    print(f"Worker session finished. Jobs attempted: {processed}. Download MP4 files from /kaggle/working/noshaabstudio/.")


if __name__ == "__main__":
    main()
