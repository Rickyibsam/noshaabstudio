"""Noshaab Studio Kaggle queue worker.

Configure Kaggle Secret NOSHAAB_WORKER_TOKEN to match Render's
PRODUCTION_WORKER_TOKEN. No credentials are stored in this file.
"""
from __future__ import annotations

import asyncio
import base64
import gc
import json
import math
import os
import re
import shutil
import subprocess
import sys
import threading
from pathlib import Path

import requests

def _run_async_in_thread(coro) -> None:
    """Run an async TTS client safely from notebook and script runtimes."""
    failure: list[BaseException] = []

    def runner() -> None:
        try:
            asyncio.run(coro)
        except BaseException as exc:
            failure.append(exc)

    thread = threading.Thread(target=runner, daemon=True)
    thread.start()
    thread.join()
    if failure:
        raise failure[0]


API_BASE = os.getenv("NOSHAAB_API_URL", "https://noshaabstudio-api.onrender.com").rstrip("/")
# Wan 2.2 TI2V-5B is the default unified text/image-to-video checkpoint.
# Kaggle GPU memory varies; override this with a compatible model only when needed.
WAN_MODEL_ID = os.getenv("NOSHAAB_WAN_MODEL_ID", "Wan-AI/Wan2.2-TI2V-5B-Diffusers").strip()
SUPPORTED = {"visuals", "long_video", "shorts", "voice", "thumbnail"}


def get_worker_token() -> str:
    # Colab and other managed runtimes pass secrets through environment variables.
    token = os.getenv("NOSHAAB_WORKER_TOKEN", "").strip()
    if token:
        return token
    # Backward-compatible Kaggle Notebook Secrets support.
    try:
        from kaggle_secrets import UserSecretsClient
        token = UserSecretsClient().get_secret("NOSHAAB_WORKER_TOKEN")
    except Exception as exc:
        raise RuntimeError(
            "Set NOSHAAB_WORKER_TOKEN securely in the runtime environment, "
            "or add the Kaggle Notebook Secret NOSHAAB_WORKER_TOKEN."
        ) from exc
    if not token:
        raise RuntimeError("Worker token secret NOSHAAB_WORKER_TOKEN is empty.")
    return token


class StudioWorker:
    def __init__(self, token: str):
        self.session = requests.Session()
        self.session.headers.update({"Authorization": f"Bearer {token}"})
        # Keep the large Wan model loaded across jobs in the same Kaggle session.
        # Re-downloading/reloading it for every queued video wastes GPU time.
        self._video_pipe = None
        self._torch = None

    def release_video_pipeline(self) -> None:
        """Release the cached video model before the Kaggle session exits."""
        if self._video_pipe is not None:
            del self._video_pipe
            self._video_pipe = None
        if self._torch is not None:
            if self._torch.cuda.is_available():
                self._torch.cuda.empty_cache()
                if hasattr(self._torch.cuda, "ipc_collect"):
                    self._torch.cuda.ipc_collect()
            self._torch = None
        gc.collect()

    def post_json(self, path: str, payload: dict | None = None, timeout: int = 60) -> dict:
        response = self.session.post(API_BASE + path, json=payload or {}, timeout=timeout)
        response.raise_for_status()
        return response.json()

    def authenticate(self) -> None:
        response = self.session.get(
            API_BASE + "/internal/production/jobs/auth-check", timeout=30
        )
        response.raise_for_status()
        result = response.json()
        if result.get("authenticated") is not True:
            raise RuntimeError("Studio API rejected the production worker token.")
        print("Studio API worker authentication: PASS", flush=True)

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
        from media_pipeline import upload_metadata
        metadata = upload_metadata(path)
        if metadata:
            encoded = base64.urlsafe_b64encode(json.dumps(metadata, separators=(",", ":")).encode("utf-8")).decode("ascii")
            headers["X-Media-Metadata"] = encoded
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
    def generation_payload(job: dict) -> dict:
        value = job.get("script") or ""
        try:
            outer = json.loads(value) if isinstance(value, str) else value
            text_value = outer.get("text") if isinstance(outer, dict) else value
            nested = json.loads(text_value) if isinstance(text_value, str) and text_value.lstrip().startswith("{") else {}
            if isinstance(nested, dict) and nested.get("noshaab_payload_version") == 1:
                return nested
        except (TypeError, json.JSONDecodeError):
            pass
        return {}

    @staticmethod
    def script_text(job: dict) -> str:
        value = job.get("script") or ""
        try:
            parsed = json.loads(value) if isinstance(value, str) else value
            if isinstance(parsed, dict):
                text_value = str(parsed.get("text") or parsed.get("script") or value).strip()
                try:
                    nested = json.loads(text_value) if text_value.startswith("{") else {}
                    if isinstance(nested, dict) and nested.get("noshaab_payload_version") == 1:
                        return str(nested.get("text") or "").strip()
                except json.JSONDecodeError:
                    pass
                return text_value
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
        """Build a distinct storyboard sized to the estimated narration duration."""
        script = self.script_text(job)
        title = str(job.get("title") or "Original story")[:140]
        language = str(job.get("language") or "en")
        kids_mode = bool(re.search(r"kids|nursery|baby|toddler|preschool|poem|abc|duck|twinkle|wheels on the bus|colors|colours|johnny|yes papa", title + " " + script, re.I))
        headings = list(re.finditer(r"(?im)^\s*SCENE\s+\d+[^\n]*", script))
        sentences = [s.strip() for s in re.split(r"(?<=[.!?؟])\s+|\n+", script) if len(s.strip()) > 12]
        if not sentences:
            sentences = [script.strip() or title]

        # A 49-frame clip at 16 fps is about 3.06 seconds. Plan enough
        # unique shots for the narration; never duplicate three prompts to
        # pretend a short prototype is a documentary.
        estimated_seconds = max(3.1, len(script.split()) / 2.35)
        requested = max(1, math.ceil(estimated_seconds / (49 / 16)))
        minimum = 15 if job.get("job_type") == "shorts" else (20 if job.get("job_type") == "long_video" else 1)
        max_scenes = max(1, min(180, int(os.getenv("NOSHAAB_MAX_SCENES", "96"))))
        target = min(max(minimum, requested), max_scenes)
        words = script.split()
        target = min(target, max(1, len(words)))
        if requested > max_scenes:
            print(f"Storyboard capped at {max_scenes} scenes; final export will fail safely if visuals do not cover narration.")

        source_chunks: list[str] = []
        if len(headings) >= target and target > 1:
            for index, match in enumerate(headings[:target]):
                finish = headings[index + 1].start() if index + 1 < len(headings) else len(script)
                source_chunks.append(script[match.start():finish].strip()[:900])
        else:
            for index in range(target):
                begin = round(index * len(words) / target)
                finish = round((index + 1) * len(words) / target)
                source_chunks.append(" ".join(words[begin:finish])[:900])
        if not source_chunks:
            source_chunks = [script[:900] or title]

        return [
            (
                f"Shot {i + 1} of a connected cinematic film, story title: {title}. "
                f"Visual direction: {chunk}. Maintain consistent character designs, clothing, "
                "age, facial features and color palette across the sequence. Show visible action "
                "and emotion, not a still image. "
                + (
                    "Create a joyful, child-safe 3D nursery-rhyme cartoon: adorable toddler and friendly parent characters, "
                    "rounded expressive faces, bright pastel colors, soft studio lighting, playful toy-filled nursery, "
                    "gentle simple dancing and clapping, warm positive expressions, safe age-appropriate actions. "
                    "Keep the exact same character designs, clothing and proportions in every shot. "
                    if kids_mode else
                    "Cinematic 3D animation, detailed environment, motivated camera movement, natural lighting, coherent anatomy, film-quality "
                )
                + f"composition. Story language: {language}. No text, subtitles, logos or watermark."
            )
            for i, chunk in enumerate(source_chunks)
        ]

    def generate_stock_video(self, job: dict, output_dir: Path, provider: str, api_key: str) -> tuple[Path, str]:
        """Render licensed stock footage using a MoneyPrinterTurbo-style provider adapter."""
        from stock_video_engine import CoverrStockEngine, PexelsStockEngine, PixabayStockEngine

        script = self.script_text(job)
        if not script:
            raise RuntimeError("The story has no script for stock-footage search.")
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        output = output_dir / f"{safe_id}.mp4"
        estimated_seconds = max(5.0, len(script.split()) / 2.1 + 3.0)
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            import imageio_ffmpeg
            ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
        engine_class = {
            "pexels": PexelsStockEngine,
            "pixabay": PixabayStockEngine,
            "coverr": CoverrStockEngine,
        }[provider]
        engine = engine_class(api_key, ffmpeg=ffmpeg)
        self.progress(job["id"], "running", 5)
        sources = engine.render(
            title=str(job.get("title") or "NOSHAAB Studio story"),
            script=script,
            output_path=output,
            duration_seconds=estimated_seconds,
            portrait=job.get("job_type") == "shorts",
            progress=lambda value: self.progress(job["id"], "running", value),
        )
        print(f"Free {provider.title()} stock-footage render completed: {len(sources)} clips.")
        print("Stock source attribution:", json.dumps(sources, ensure_ascii=False))
        return output, f"{provider.title()} stock footage / FFmpeg"

    def generate_video(self, job: dict, output_dir: Path) -> tuple[Path, str]:
        engine = os.getenv("NOSHAAB_VIDEO_ENGINE", "auto").strip().lower()
        preferred = os.getenv("NOSHAAB_STOCK_PROVIDER", "auto").strip().lower()
        if engine not in {"auto", "wan", "stock"}:
            raise RuntimeError("NOSHAAB_VIDEO_ENGINE must be auto, wan, or stock.")
        providers = {
            "coverr": ("NOSHAAB_COVERR_API_KEY",),
            "pixabay": ("NOSHAAB_PIXABAY_API_KEY",),
            "pexels": ("NOSHAAB_PEXELS_API_KEY",),
        }
        if preferred not in {"auto", *providers.keys()}:
            raise RuntimeError("NOSHAAB_STOCK_PROVIDER must be auto, pexels, pixabay, or coverr.")
        available = [(name, os.getenv(envs[0], "").strip()) for name, envs in providers.items()]
        available = [(name, key) for name, key in available if key]
        if preferred != "auto":
            available = [(name, key) for name, key in available if name == preferred]
        if engine == "stock" and not available:
            raise RuntimeError("Stock mode needs a configured free provider key: COVERR_API_KEY, PIXABAY_API_KEY, or PEXELS_API_KEY.")
        if engine == "stock" or (engine == "auto" and available):
            provider, api_key = available[0]
            return self.generate_stock_video(job, output_dir, provider, api_key)
        if engine == "auto":
            print("No stock-provider key configured; keeping the existing Wan GPU engine.")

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
        payload = self.generation_payload(job)
        source_image = None
        image_data = payload.get("image_data")
        if image_data:
            try:
                from PIL import Image
                header, encoded = str(image_data).split(",", 1)
                if "image/" not in header or len(encoded) > 450_000:
                    raise ValueError("Unsupported or oversized reference image.")
                raw_image = base64.b64decode(encoded, validate=True)
                source_image = work_dir / "reference.jpg"
                from io import BytesIO
                with Image.open(BytesIO(raw_image)) as image:
                    image.convert("RGB").save(source_image, format="JPEG", quality=90)
                print("Wan image-to-video reference image prepared.")
            except Exception as exc:
                raise RuntimeError(f"Reference image could not be decoded: {exc}") from exc
        self.progress(job["id"], "running", 5)
        pipe = self._video_pipe
        if pipe is None:
            # Model weights can take several minutes to load on a free Kaggle session.
            # Keep the job lease alive without changing its visible progress.
            heartbeat_stop = threading.Event()
            def keep_model_load_alive() -> None:
                while not heartbeat_stop.wait(60):
                    try:
                        self.progress(job["id"], "running", 5)
                        print(f"{WAN_MODEL_ID} is still loading; production job remains active.")
                    except Exception as heartbeat_error:
                        print("Progress heartbeat warning:", heartbeat_error)
            heartbeat = threading.Thread(target=keep_model_load_alive, daemon=True)
            heartbeat.start()
            try:
                # Reduce peak host-RAM usage while loading model weights.
                pipe = WanPipeline.from_pretrained(
                    WAN_MODEL_ID,
                    torch_dtype=torch.float16,
                    low_cpu_mem_usage=True,
                )
                if hasattr(pipe, "enable_model_cpu_offload"):
                    pipe.enable_model_cpu_offload()
                else:
                    pipe.to("cuda")
                if hasattr(pipe, "enable_vae_tiling"):
                    pipe.enable_vae_tiling()
                self._video_pipe = pipe
                self._torch = torch
                print(f"{WAN_MODEL_ID} model cached for subsequent video jobs in this Kaggle session.")
            finally:
                heartbeat_stop.set()
                heartbeat.join(timeout=3)

        clips: list[Path] = []
        try:
            for index, prompt in enumerate(prompts):
                percent = 10 + int(index * 72 / len(prompts))
                self.progress(job["id"], "running", percent)
                print(f"Rendering cinematic shot {index + 1}/{len(prompts)}")
                # Shorts render in native portrait orientation (9:16); other jobs remain landscape.
                frame_height, frame_width = (832, 480) if job.get("job_type") == "shorts" else (480, 832)
                generation_args = {
                    "prompt": prompt,
                    "negative_prompt": "blurry, distorted, low quality, watermark, text, logo, malformed hands, extra limbs, flicker, static image",
                    "height": frame_height, "width": frame_width, "num_frames": 49, "num_inference_steps": 25,
                    "guidance_scale": 5.0,
                    "generator": torch.Generator(device="cuda").manual_seed(4200 + index),
                }
                # The TI2V-5B checkpoint accepts an image and prompt together.
                # Use the supplied reference on the opening shot; later shots follow the storyboard.
                if source_image is not None and index == 0:
                    from diffusers.utils import load_image
                    generation_args["image"] = load_image(str(source_image))
                result = pipe(**generation_args)
                clip = work_dir / f"shot_{index + 1:02d}.mp4"
                # Export one shot at a time, then release every frame reference.
                frames = result.frames[0]
                export_to_video(frames, str(clip), fps=16)
                clips.append(clip)
                del frames
                del result
                gc.collect()
                torch.cuda.empty_cache()
                if hasattr(torch.cuda, "ipc_collect"):
                    torch.cuda.ipc_collect()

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
            # Keep the model resident for the next claimed video job. Per-shot
            # intermediates are still released below to limit peak VRAM use.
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
        # MoneyPrinterTurbo-inspired natural voice option: Edge TTS is free
        # and keyless. If the service/package is unavailable, retain the
        # existing local eSpeak-NG fallback without blocking the job.
        tts_provider = os.getenv("NOSHAAB_TTS_PROVIDER", "edge").strip().lower()
        if tts_provider in {"edge", "auto"}:
            try:
                import edge_tts
                language_hint = str(job.get("language") or "en").lower()
                voice_name = "ur-PK-UzmaNeural" if language_hint in {"ur", "urdu"} else "en-US-AriaNeural"
                safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
                edge_output = output_dir / f"{safe_id}.mp3"
                _run_async_in_thread(edge_tts.Communicate(text[:120000], voice_name).save(str(edge_output)))
                if edge_output.is_file() and edge_output.stat().st_size > 512:
                    print(f"Natural narration generated with free Edge TTS voice: {voice_name}")
                    return edge_output
                raise RuntimeError("Edge TTS returned an empty audio file.")
            except Exception as edge_error:
                print(f"Edge TTS unavailable; falling back to local eSpeak-NG ({type(edge_error).__name__}).")
        # Local open-source TTS fallback; no paid voice API or network service.
        check = subprocess.run(["bash", "-lc", "command -v espeak-ng"], capture_output=True, text=True)
        if check.returncode != 0:
            subprocess.run(["apt-get", "update", "-qq"], check=True)
            subprocess.run(["apt-get", "install", "-y", "-qq", "espeak-ng", "ffmpeg"], check=True)
        language = str(job.get("language") or "en").lower()
        voice = "ur" if language in {"ur", "urdu"} else "en"
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(job["id"]))
        wav = output_dir / f"{safe_id}.wav"
        mp3 = output_dir / f"{safe_id}.mp3"
        self.progress(job["id"], "running", 45)
        subprocess.run(["espeak-ng", "-v", voice, "-s", "145", "-w", str(wav), text[:120000]], check=True)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-codec:a", "libmp3lame", "-q:a", "3", str(mp3)], check=True)
        if not mp3.exists() or mp3.stat().st_size < 512:
            raise RuntimeError("Voice synthesis did not produce a valid audio file.")
        return mp3

    def generate_subtitles(self, audio_path: Path, output_dir: Path, language: str) -> Path:
        """Transcribe narration into timestamped SRT captions with Whisper."""
        try:
            import torch
            import whisper
        except ImportError:
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "openai-whisper"], check=True)
            import torch
            import whisper
        model_name = os.getenv("NOSHAAB_WHISPER_MODEL", "tiny")
        # Keep Whisper on CPU by default so it cannot compete with diffusion for VRAM.
        whisper_device = os.getenv("NOSHAAB_WHISPER_DEVICE", "cpu").strip().lower()
        if whisper_device not in {"cpu", "cuda"}:
            whisper_device = "cpu"
        if whisper_device == "cuda" and not torch.cuda.is_available():
            print("Whisper CUDA requested but unavailable; falling back to CPU.")
            whisper_device = "cpu"
        model = whisper.load_model(model_name, device=whisper_device)
        normalized = language.lower()
        language_code = "ur" if normalized in {"ur", "urdu"} else ("en" if normalized in {"en", "english"} else None)
        result = model.transcribe(str(audio_path), language=language_code, fp16=(whisper_device == "cuda"))
        segments = result.get("segments") or []
        if not segments:
            raise RuntimeError("Whisper could not create timed subtitle segments.")
        safe_id = re.sub(r"[^a-zA-Z0-9_-]", "", str(audio_path.stem))
        output = output_dir / f"{safe_id}.srt"
        output.write_text(format_srt(segments), encoding="utf-8")
        del model
        gc.collect()
        if torch.cuda.is_available():
            torch.cuda.empty_cache()
        return output

    def render_final_media(self, job: dict, raw_video: Path, output_dir: Path) -> Path:
        """Add narration, Whisper captions and an explicitly supplied licensed music bed."""
        from media_pipeline import assemble_narrated_video, format_srt, write_manifest, probe_media, create_original_music_bed
        language = str(job.get("language") or "en")
        self.progress(job["id"], "running", 90)
        narration = self.generate_voice(job, output_dir)
        subtitles = self.generate_subtitles(narration, output_dir, language)
        configured_music = os.getenv("NOSHAAB_MUSIC_PATH", "").strip()
        music = Path(configured_music) if configured_music else None
        if music and not music.is_file():
            raise RuntimeError("NOSHAAB_MUSIC_PATH is set but the licensed music file was not found.")
        if music is None and os.getenv("NOSHAAB_AUTO_MUSIC", "true").strip().lower() not in {"0", "false", "no"}:
            music = output_dir / f"{raw_video.stem}_original_music.wav"
            narration_info = probe_media(narration, require_video=False)
            create_original_music_bed(music, narration_info["duration"])
            print("Original synthesized background music bed created (no third-party track).")
        final_path = output_dir / f"{raw_video.stem}_final.mp4"
        report = assemble_narrated_video(
            raw_video, narration, final_path, subtitles_path=subtitles,
            music_path=music, music_volume=float(os.getenv("NOSHAAB_MUSIC_VOLUME", "0.12")),
            output_size=(1080, 1920) if job.get("job_type") == "shorts" else (1920, 1080),
        )
        write_manifest(final_path, report, format_name=str(job.get("job_type") or "video"), language=language)
        print("Final media validation:", json.dumps(report))
        if music:
            print("Background music bed applied from configured licensed asset.")
        else:
            print("No music bed configured; final export contains narration and subtitles only.")
        return final_path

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
                raw_video, gpu = self.generate_video(job, output_dir)
                print(f"Video generated on {gpu}")
                # Free Wan weights before TTS, Whisper and final FFmpeg assembly.
                self.release_video_pipeline()
                gc.collect()
                if kind in {"long_video", "shorts"}:
                    output = self.render_final_media(job, raw_video, output_dir)
                else:
                    output = raw_video
                mime = "video/mp4"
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
    worker.authenticate()
    output_dir = Path(os.getenv("NOSHAAB_OUTPUT_DIR", "/kaggle/working/noshaabstudio"))
    output_dir.mkdir(parents=True, exist_ok=True)
    max_jobs = max(1, min(4, int(os.getenv("NOSHAAB_MAX_JOBS", "4"))))
    processed = 0
    try:
        while processed < max_jobs:
            if not worker.run_once(output_dir):
                break
            processed += 1
    finally:
        worker.release_video_pipeline()
    print(f"Worker session finished. Jobs attempted: {processed}. Output folder: {output_dir}")


if __name__ == "__main__":
    main()
