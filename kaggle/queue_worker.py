"""Noshaab Studio Kaggle queue worker.

Configure Kaggle Secret NOSHAAB_WORKER_TOKEN to match Render's
PRODUCTION_WORKER_TOKEN. No credentials are stored in this file.
"""
from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path

import requests

API_BASE = os.getenv("NOSHAAB_API_URL", "https://noshaabstudio-api.onrender.com").rstrip("/")
SUPPORTED = {"visuals", "long_video", "shorts", "voice", "thumbnail"}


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
        self.session.headers.update({"Authorization": f"Bearer {token}"})

    def post_json(self, path: str, payload: dict | None = None, timeout: int = 60) -> dict:
        response = self.session.post(API_BASE + path, json=payload or {}, timeout=timeout)
        response.raise_for_status()
        return response.json()

    def claim(self) -> dict | None:
        return self.post_json("/internal/production/jobs/claim").get("job")

    def progress(self, job_id: str, status: str, percent: int, error: str | None = None) -> None:
        body = {"status": status, "progress": percent}
        if error:
            body["error_message"] = error[:900]
        self.post_json(f"/internal/production/jobs/{job_id}/progress", body)

    def upload(self, job: dict, path: Path, mime_type: str) -> dict:
        headers = {
            "Authorization": self.session.headers["Authorization"],
            "Content-Type": mime_type,
            "X-File-Name": path.name,
        }
        with path.open("rb") as media_file:
            response = requests.post(
                f"{API_BASE}/internal/production/jobs/{job['id']}/media",
                headers=headers,
                data=media_file,
                timeout=600,
            )
        response.raise_for_status()
        return response.json().get("media", {})

    @staticmethod
    def script_text(job: dict) -> str:
        value = job.get("script") or ""
        try:
            parsed = json.loads(value) if isinstance(value, str) else value
            if isinstance(parsed, dict):
                return str(parsed.get("text") or parsed.get("script") or value).strip()
        except (TypeError, json.JSONDecodeError):
            pass
        return str(value).strip()

    def prompt_for(self, job: dict) -> str:
        script = re.sub(r"\s+", " ", self.script_text(job))[:1800]
        title = str(job.get("title") or "Original cinematic scene")[:140]
        language = str(job.get("language") or "en")
        return (
            f"Cinematic video for the original story titled {title}. "
            f"Story context: {script}. Create a coherent visual scene, expressive natural movement, "
            "cinematic composition, consistent characters, detailed environment, realistic lighting. "
            f"Story language metadata: {language}. Do not render words, subtitles, logos or watermarks."
        )

    def scene_prompts(self, job: dict) -> list[str]:
        """Turn a story script into a short sequence of distinct cinematic shots."""
        script = self.script_text(job)
        title = str(job.get("title") or "Original story")[:140]
        language = str(job.get("language") or "en")
        headings = list(re.finditer(r"(?im)^\s*SCENE\s+\d+[^\n]*", script))
        chunks: list[str] = []
        if len(headings) >= 2:
            for index, match in enumerate(headings[:4]):
                end = headings[index + 1].start() if index + 1 < len(headings) else len(script)
                block = script[match.start():end].strip()
                chunks.append(block[:900])
        else:
            paragraphs = [p.strip() for p in re.split(r"\n\s*\n", script) if len(p.strip()) > 80]
            if len(paragraphs) >= 2:
                chunks = paragraphs[:3]
            else:
                sentences = [s.strip() for s in re.split(r"(?<=[.!?])\s+", script) if s.strip()]
                groups = max(1, min(3, len(sentences)))
                chunks = [" ".join(sentences[i::groups])[:900] for i in range(groups)]
        if not chunks:
            chunks = [script[:900] or title]
        target = 1 if job.get("job_type") == "visuals" else (4 if job.get("job_type") == "long_video" else 3)
        if len(chunks) < target:
            chunks = [chunks[i % len(chunks)] for i in range(target)]
        return [
            (
                f"Shot {i + 1} of a connected cinematic animated film, story title: {title}. "
                f"Visual direction for this shot: {chunk}. "
                "Maintain the same character designs, clothing, age, facial features and color palette "
                "across every shot. Show visible character action and emotion, not a still image. "
                "Use cinematic 3D animation, expressive faces, detailed environment, motivated camera "
                "movement, dramatic but natural lighting, coherent anatomy and film-quality composition. "
                f"Story language metadata: {language}. No text, subtitles, logos or watermark."
            )
            for i, chunk in enumerate(chunks[:target])
        ]

    def generate_video(self, job: dict, output_dir: Path) -> tuple[Path, str]:
        try:
            import torch
            from diffusers import WanPipeline
            from diffusers.utils import export_to_video
        except ImportError:
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "diffusers>=0.32.2", "transformers>=4.46.0", "accelerate", "sentencepiece", "ftfy", "imageio[ffmpeg]", "imageio-ffmpeg"], check=True)
            import torch
            from diffusers import WanPipeline
            from diffusers.utils import export_to_video

        if not torch.cuda.is_available():
            raise RuntimeError("Kaggle GPU is unavailable. Enable a GPU accelerator and restart the notebook.")
        gpu = torch.cuda.get_device_name(0)
        print(f"GPU ready: {gpu}")
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        output = output_dir / f"{safe_id}.mp4"
        work_dir = output_dir / f"{safe_id}_shots"
        work_dir.mkdir(parents=True, exist_ok=True)
        prompts = self.scene_prompts(job)
        self.progress(job["id"], "running", 5)
        # Model weights can take several minutes to load on a free Kaggle session.
        # Keep the job lease alive without changing its visible progress.
        heartbeat_stop = threading.Event()
        def keep_model_load_alive() -> None:
            while not heartbeat_stop.wait(60):
                try:
                    self.progress(job["id"], "running", 5)
                    print("Wan 2.1 is still loading; production job remains active.")
                except Exception as heartbeat_error:
                    print("Progress heartbeat warning:", heartbeat_error)
        heartbeat = threading.Thread(target=keep_model_load_alive, daemon=True)
        heartbeat.start()
        try:
            pipe = WanPipeline.from_pretrained(
                "Wan-AI/Wan2.1-T2V-1.3B-Diffusers", torch_dtype=torch.float16
            )
        finally:
            heartbeat_stop.set()
            heartbeat.join(timeout=3)
        if hasattr(pipe, "enable_model_cpu_offload"):
            pipe.enable_model_cpu_offload()
        else:
            pipe.to("cuda")
        if hasattr(pipe, "enable_vae_tiling"):
            pipe.enable_vae_tiling()

        clips: list[Path] = []
        try:
            for index, prompt in enumerate(prompts):
                percent = 10 + int(index * 72 / len(prompts))
                self.progress(job["id"], "running", percent)
                print(f"Rendering cinematic shot {index + 1}/{len(prompts)}")
                # Shorts render in native portrait orientation (9:16); other jobs remain landscape.
                frame_height, frame_width = (832, 480) if job.get("job_type") == "shorts" else (480, 832)
                result = pipe(
                    prompt=prompt,
                    negative_prompt="blurry, distorted, low quality, watermark, text, logo, malformed hands, extra limbs, flicker, static image",
                    height=frame_height, width=frame_width, num_frames=49, num_inference_steps=25,
                    guidance_scale=5.0,
                    generator=torch.Generator(device="cuda").manual_seed(4200 + index),
                )
                clip = work_dir / f"shot_{index + 1:02d}.mp4"
                export_to_video(result.frames[0], str(clip), fps=16)
                clips.append(clip)
                del result
                torch.cuda.empty_cache()

            # Re-encode and join shots into one continuous MP4 for reliable playback.
            concat_file = work_dir / "concat.txt"
            concat_file.write_text("".join(f"file '{p.as_posix()}'\n" for p in clips), encoding="utf-8")
            ffmpeg = shutil.which("ffmpeg")
            if not ffmpeg:
                subprocess.run([sys.executable, "-m", "pip", "install", "-q", "imageio-ffmpeg"], check=True)
                import imageio_ffmpeg
                ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
            self.progress(job["id"], "running", 88)
            subprocess.run(
                [ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
                 "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                 "-movflags", "+faststart", str(output)],
                check=True, capture_output=True, text=True
            )
        finally:
            del pipe
            torch.cuda.empty_cache()
        if not output.exists() or output.stat().st_size < 1024:
            raise RuntimeError("Video render did not produce a valid MP4 file.")
        duration = subprocess.run(
            [ffmpeg, "-i", str(output)], capture_output=True, text=True
        ).stderr
        print(f"Rendered {len(clips)} connected shots. {duration.split('Duration:')[-1].split(',')[0] if 'Duration:' in duration else ''}")
        return output, gpu

    def generate_voice(self, job: dict, output_dir: Path) -> Path:
        text = self.script_text(job)
        if not text:
            raise RuntimeError("The story has no narration text.")
        self.progress(job["id"], "running", 12)
        # Local open-source TTS; no paid voice API or network service.
        check = subprocess.run(["bash", "-lc", "command -v espeak-ng"], capture_output=True, text=True)
        if check.returncode != 0:
            subprocess.run(["apt-get", "update", "-qq"], check=True)
            subprocess.run(["apt-get", "install", "-y", "-qq", "espeak-ng", "ffmpeg"], check=True)
        language = str(job.get("language") or "en").lower()
        voice = "ur" if language == "ur" else "en"
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        wav = output_dir / f"{safe_id}.wav"
        mp3 = output_dir / f"{safe_id}.mp3"
        self.progress(job["id"], "running", 45)
        subprocess.run(["espeak-ng", "-v", voice, "-s", "145", "-w", str(wav), text[:120000]], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "3", str(mp3)], check=True)
        if not mp3.exists() or mp3.stat().st_size < 512:
            raise RuntimeError("Voice synthesis did not produce a valid audio file.")
        return mp3

    def generate_thumbnail(self, job: dict, output_dir: Path) -> Path:
        from PIL import Image, ImageDraw, ImageFont
        self.progress(job["id"], "running", 20)
        image = Image.new("RGB", (1280, 720), (24, 29, 38))
        draw = ImageDraw.Draw(image)
        for y in range(720):
            shade = int(28 + 38 * y / 720)
            draw.line((0, y, 1280, y), fill=(shade, shade + 5, shade + 12))
        draw.rectangle((0, 0, 1280, 18), fill=(197, 160, 89))
        title = str(job.get("title") or "Noshaab Studio")[:100]
        font_path = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
        font = ImageFont.truetype(font_path, 68) if Path(font_path).exists() else ImageFont.load_default()
        words, lines, current = title.split(), [], ""
        for word in words:
            candidate = (current + " " + word).strip()
            if draw.textbbox((0, 0), candidate, font=font)[2] > 1080 and current:
                lines.append(current)
                current = word
            else:
                current = candidate
        if current:
            lines.append(current)
        self.progress(job["id"], "running", 70)
        line_height = 90
        y = (720 - min(len(lines), 4) * line_height) // 2
        for line in lines[:4]:
            draw.text((86, y), line, font=font, fill=(248, 247, 244), stroke_width=2, stroke_fill=(15, 17, 21))
            y += line_height
        draw.text((88, 640), "NOSHAAB STUDIO", font=ImageFont.load_default(), fill=(197, 160, 89))
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        output = output_dir / f"{safe_id}.png"
        image.save(output, format="PNG", optimize=True)
        return output

    def run_once(self, output_dir: Path) -> bool:
        job = self.claim()
        if not job:
            print("Queue is empty. No supported jobs are waiting.")
            return False
        print(f"Claimed {job['job_type']} job {job['id']} — {job.get('title', 'Untitled')}")
        try:
            kind = job["job_type"]
            if kind not in SUPPORTED:
                raise RuntimeError("This worker does not support this job type.")
            if kind in {"visuals", "long_video", "shorts"}:
                output, gpu = self.generate_video(job, output_dir)
                mime = "video/mp4"
                print(f"Video generated on {gpu}")
            elif kind == "voice":
                output = self.generate_voice(job, output_dir)
                mime = "audio/mpeg"
            else:
                output = self.generate_thumbnail(job, output_dir)
                mime = "image/png"
            self.progress(job["id"], "running", 94)
            media = self.upload(job, output, mime)
            self.progress(job["id"], "completed", 100)
            print(json.dumps({"job_id": job["id"], "media_id": media.get("id"), "file": output.name, "bytes": output.stat().st_size}))
        except Exception as exc:
            message = f"{type(exc).__name__}: {exc}"
            print("Job failed:", message)
            try:
                self.progress(job["id"], "failed", 0, message)
            except Exception as update_exc:
                print("Could not report failure to Studio:", update_exc)
        return True


def main() -> None:
    worker = StudioWorker(get_worker_token())
    output_dir = Path("/kaggle/working/noshaabstudio")
    output_dir.mkdir(parents=True, exist_ok=True)
    max_jobs = max(1, min(4, int(os.getenv("NOSHAAB_MAX_JOBS", "1"))))
    processed = 0
    while processed < max_jobs:
        if not worker.run_once(output_dir):
            break
        processed += 1
    print(f"Worker session finished. Jobs attempted: {processed}. Output folder: {output_dir}")


if __name__ == "__main__":
    main()
