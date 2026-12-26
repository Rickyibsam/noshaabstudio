"""Post-production helpers for Noshaab Studio's free Kaggle worker.

This module deliberately fails closed when generated footage is shorter than
its narration. It never silently loops a tiny AI clip into a fake documentary.
"""
from __future__ import annotations

import json
import re
import shutil
import subprocess
from pathlib import Path
from typing import Any


class MediaPipelineError(RuntimeError):
    pass


def format_srt(segments: list[dict[str, Any]]) -> str:
    """Format Whisper segments as a standards-compliant UTF-8 SRT document."""
    def stamp(seconds: float) -> str:
        milliseconds = max(0, int(float(seconds) * 1000))
        hours, remainder = divmod(milliseconds, 3_600_000)
        minutes, remainder = divmod(remainder, 60_000)
        whole_seconds, millis = divmod(remainder, 1000)
        return f"{hours:02d}:{minutes:02d}:{whole_seconds:02d},{millis:03d}"

    lines = []
    for index, segment in enumerate(segments, start=1):
        caption = re.sub(r"\s+", " ", str(segment.get("text") or "")).strip()
        if caption:
            lines.extend([
                str(index),
                f"{stamp(segment['start'])} --> {stamp(segment['end'])}",
                caption,
                "",
            ])
    if not lines:
        raise MediaPipelineError("Whisper returned no readable subtitle text.")
    return "\n".join(lines) + "\n"


def _ffmpeg() -> str:
    binary = shutil.which("ffmpeg")
    if not binary:
        raise MediaPipelineError("FFmpeg is required for final media assembly.")
    return binary


def probe_media(path: Path, require_video: bool = True) -> dict[str, Any]:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        raise MediaPipelineError("ffprobe is required to validate exported media.")
    result = subprocess.run(
        [ffprobe, "-v", "error", "-show_streams", "-show_format", "-of", "json", str(path)],
        check=True, capture_output=True, text=True,
    )
    try:
        data = json.loads(result.stdout)
    except json.JSONDecodeError as exc:
        raise MediaPipelineError("ffprobe returned invalid media metadata.") from exc
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if require_video and not video:
        raise MediaPipelineError("The render has no video stream.")
    return {
        "duration": float(data.get("format", {}).get("duration") or 0),
        "width": int((video or {}).get("width") or 0),
        "height": int((video or {}).get("height") or 0),
        "video_codec": (video or {}).get("codec_name"),
        "audio_codec": audio.get("codec_name") if audio else None,
        "has_audio": audio is not None,
    }


def assemble_narrated_video(
    video_path: Path,
    narration_path: Path,
    output_path: Path,
    subtitles_path: Path | None = None,
    music_path: Path | None = None,
    music_volume: float = 0.12,
    output_size: tuple[int, int] | None = None,
) -> dict[str, Any]:
    """Mux narration/music and optional SRT captions onto existing footage.

    The footage must cover the full narration. A short prototype is rejected
    rather than looped or stretched, which protects documentary quality.
    """
    ffmpeg = _ffmpeg()
    video = probe_media(video_path)
    narration = probe_media(narration_path, require_video=False)
    if not narration.get("has_audio"):
        raise MediaPipelineError("Narration asset contains no audio stream.")
    if video["duration"] <= 0 or narration["duration"] <= 0:
        raise MediaPipelineError("Video and narration must have measurable duration.")
    if video["duration"] + 0.35 < narration["duration"]:
        raise MediaPipelineError(
            f"Visual coverage ({video['duration']:.1f}s) is shorter than narration "
            f"({narration['duration']:.1f}s). Generate more scenes before export."
        )
    if not 0 <= music_volume <= 0.35:
        raise MediaPipelineError("Background music volume must be between 0 and 0.35.")

    command = [ffmpeg, "-y", "-i", str(video_path), "-i", str(narration_path)]
    if music_path:
        command += ["-i", str(music_path)]
    filters = ["[1:a]loudnorm=I=-16:TP=-1.5:LRA=11[voice]"]
    if music_path:
        music_input = 2
        filters.append(f"[{music_input}:a]volume={music_volume}[music]")
        filters.append("[voice][music]amix=inputs=2:duration=first:dropout_transition=2[aout]")
    else:
        filters.append("[voice]anull[aout]")
    if output_size:
        width, height = output_size
        if width < 2 or height < 2:
            raise MediaPipelineError("Output dimensions must be at least 2 pixels.")
        filters.append(
            f"[0:v]scale={width}:{height}:force_original_aspect_ratio=decrease,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2,setsar=1[vbase]"
        )
        video_source = "[vbase]"
    else:
        video_source = "[0:v:0]"
    if subtitles_path:
        subtitle_arg = str(subtitles_path).replace("\\", "\\\\").replace(":", "\\:")
        filters.append(f"{video_source}subtitles='{subtitle_arg}':force_style='FontName=DejaVu Sans,FontSize=20,Outline=2,Shadow=1,Alignment=2'[vout]")
        video_map = "[vout]"
    elif output_size:
        filters.append("[vbase]null[vout]")
        video_map = "[vout]"
    else:
        video_map = "0:v:0"
    command += ["-filter_complex", ";".join(filters), "-map", video_map, "-map", "[aout]",
                "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", str(output_path)]
    subprocess.run(command, check=True, capture_output=True, text=True)
    report = probe_media(output_path)
    if not report["has_audio"] or report["duration"] < min(narration["duration"] - 0.5, video["duration"] - 0.5):
        raise MediaPipelineError("Final export failed audio/video duration validation.")
    return report



def create_original_music_bed(output_path: Path, duration_seconds: float, sample_rate: int = 22050) -> Path:
    """Synthesize a quiet, original ambient chord bed; no sampled/copyrighted audio."""
    import wave
    import numpy as np

    duration = max(1.0, min(float(duration_seconds), 3600.0))
    total = int(duration * sample_rate)
    audio = np.zeros(total, dtype=np.float32)
    progressions = [
        (261.63, 329.63, 392.00),
        (220.00, 261.63, 329.63),
        (174.61, 220.00, 261.63),
        (196.00, 246.94, 293.66),
    ]
    chord_seconds = 4.0
    for chord_index, start in enumerate(np.arange(0.0, duration, chord_seconds)):
        end = min(duration, start + chord_seconds)
        first, last = int(start * sample_rate), int(end * sample_rate)
        t = np.arange(last - first, dtype=np.float32) / sample_rate
        envelope = np.minimum(1.0, t / 0.8) * np.minimum(1.0, np.maximum(0.0, (end - start - t) / 0.9))
        chord = np.zeros_like(t)
        for frequency in progressions[chord_index % len(progressions)]:
            chord += np.sin(2 * np.pi * frequency * t)
            chord += 0.22 * np.sin(2 * np.pi * frequency * 2.0 * t)
        audio[first:last] += (chord / 3.66) * envelope * 0.10
    peak = float(np.max(np.abs(audio))) if audio.size else 0.0
    if peak > 0.8:
        audio *= 0.8 / peak
    pcm = (np.clip(audio, -1.0, 1.0) * 32767).astype("<i2")
    output_path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(output_path), "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(sample_rate)
        wav.writeframes(pcm.tobytes())
    return output_path


def write_manifest(output_path: Path, report: dict[str, Any], *, format_name: str, language: str) -> Path:
    manifest = output_path.with_suffix(".manifest.json")
    manifest.write_text(json.dumps({
        "file": output_path.name,
        "format": format_name,
        "language": language,
        "validation": report,
    }, indent=2), encoding="utf-8")
    return manifest


def upload_metadata(media_path: Path) -> dict[str, Any]:
    """Read the quality manifest that accompanies a final MP4 upload."""
    manifest = media_path.with_suffix(".manifest.json")
    if not manifest.is_file():
        return {}
    try:
        payload = json.loads(manifest.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise MediaPipelineError("Final media quality manifest is missing or invalid.") from exc
    validation = payload.get("validation")
    if not isinstance(validation, dict):
        raise MediaPipelineError("Final media quality manifest has no validation report.")
    try:
        duration = float(validation.get("duration") or 0)
        width = int(validation.get("width") or 0)
        height = int(validation.get("height") or 0)
    except (TypeError, ValueError) as exc:
        raise MediaPipelineError("Final media quality manifest has invalid dimensions or duration.") from exc
    if duration <= 0 or width <= 0 or height <= 0 or validation.get("has_audio") is not True:
        raise MediaPipelineError("Final MP4 must have positive duration, valid dimensions and an audio stream.")
    return {
        "format": str(payload.get("format") or "")[:40],
        "language": str(payload.get("language") or "")[:20],
        "validation": {
            "duration": duration,
            "width": width,
            "height": height,
            "video_codec": str(validation.get("video_codec") or "")[:40],
            "audio_codec": str(validation.get("audio_codec") or "")[:40],
            "has_audio": True,
        },
    }
