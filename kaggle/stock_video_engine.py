"""Optional MoneyPrinterTurbo-inspired stock-footage renderer.

Uses the Pexels free API and FFmpeg; it does not call paid video-generation APIs.
The original MoneyPrinterTurbo project is MIT-licensed; this is a small,
independent adapter for NOSHAAB Studio's existing queue contract.
"""
from __future__ import annotations

import json
import math
import os
import re
import subprocess
from pathlib import Path
from typing import Callable
from urllib.parse import urlparse

import requests


PEXELS_SEARCH_URL = "https://api.pexels.com/v1/videos/search"
PIXABAY_SEARCH_URL = "https://pixabay.com/api/videos/"
COVERR_SEARCH_URL = "https://api.coverr.co/videos"
MAX_CLIPS = 60
MAX_DOWNLOAD_BYTES = 180 * 1024 * 1024
STOP_WORDS = {
    "about", "after", "again", "along", "also", "among", "and", "are", "around",
    "because", "before", "being", "between", "could", "during", "each", "from",
    "have", "into", "just", "more", "most", "near", "once", "only", "other",
    "over", "same", "some", "than", "that", "their", "them", "then", "there",
    "these", "they", "this", "those", "through", "under", "until", "very",
    "when", "where", "which", "while", "with", "would", "your", "the", "for",
    "was", "were", "will", "you", "his", "her", "she", "him", "our", "out",
    "not", "but", "all", "any", "can", "who", "what", "how", "why", "its",
}


class StockVideoError(RuntimeError):
    pass


def _safe_query(title: str, text: str) -> str:
    source = f"{title} {text}"
    words = re.findall(r"[A-Za-z][A-Za-z'-]{2,}", source.lower())
    selected: list[str] = []
    for word in words:
        if word in STOP_WORDS or word in selected:
            continue
        selected.append(word)
        if len(selected) >= 7:
            break
    return " ".join(selected) or re.sub(r"[^\w -]", " ", title).strip()[:80]


def build_search_terms(title: str, script: str, count: int) -> list[str]:
    """Create varied stock-search queries from consecutive script chunks."""
    sentences = [
        part.strip() for part in re.split(r"(?<=[.!?؟])\s+|\n+", script)
        if len(part.strip()) > 8
    ]
    if not sentences:
        sentences = [script or title]
    terms: list[str] = []
    for index in range(count):
        chunk = sentences[min(index, len(sentences) - 1)]
        query = _safe_query(title, chunk)
        if query not in terms:
            terms.append(query)
        else:
            terms.append(_safe_query(title, " ".join(sentences) + f" scene {index + 1}"))
    return terms


class PexelsStockEngine:
    provider_name = "pexels"
    allowed_download_hosts = ("pexels.com",)
    def __init__(
        self,
        api_key: str,
        ffmpeg: str | None = None,
        session: requests.Session | None = None,
    ):
        self.api_key = (api_key or "").strip()
        self.ffmpeg = ffmpeg or "ffmpeg"
        self.session = session or requests.Session()
        self.session.headers.update({
            "Authorization": self.api_key,
            "User-Agent": "NOSHAAB-Studio/1.0 (Pexels stock-footage adapter)",
        })

    def _search(self, query: str, portrait: bool) -> dict:
        response = self.session.get(
            PEXELS_SEARCH_URL,
            params={"query": query, "per_page": 15, "orientation": "portrait" if portrait else "landscape"},
            timeout=(20, 45),
        )
        response.raise_for_status()
        payload = response.json()
        if not isinstance(payload, dict) or not isinstance(payload.get("videos"), list):
            raise StockVideoError("Pexels returned an unsupported search response.")
        return payload

    @staticmethod
    def _select_video(payload: dict, portrait: bool) -> tuple[dict, dict] | None:
        minimum_width, minimum_height = (360, 640) if portrait else (640, 360)
        candidates: list[tuple[int, dict, dict]] = []
        for video in payload.get("videos", []):
            if not isinstance(video, dict) or float(video.get("duration") or 0) < 5:
                continue
            files = video.get("video_files")
            if not isinstance(files, list):
                continue
            for rendition in files:
                if not isinstance(rendition, dict):
                    continue
                try:
                    width, height = int(rendition.get("width") or 0), int(rendition.get("height") or 0)
                except (TypeError, ValueError):
                    continue
                link = rendition.get("link")
                if not isinstance(link, str) or urlparse(link).scheme != "https":
                    continue
                if width < minimum_width or height < minimum_height:
                    continue
                if portrait != (height > width):
                    continue
                candidates.append((width * height, video, rendition))
        if not candidates:
            return None
        _, video, rendition = min(candidates, key=lambda item: item[0])
        return video, rendition

    def _download(self, url: str, destination: Path) -> None:
        parsed = urlparse(url)
        hostname = (parsed.hostname or "").lower()
        if parsed.scheme != "https" or not any(hostname == domain or hostname.endswith("." + domain) for domain in self.allowed_download_hosts):
            raise StockVideoError("Pexels returned a media URL outside its trusted HTTPS CDN.")
        total = 0
        with requests.get(url, stream=True, timeout=(20, 120)) as response:
            response.raise_for_status()
            with destination.open("wb") as output:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if not chunk:
                        continue
                    total += len(chunk)
                    if total > MAX_DOWNLOAD_BYTES:
                        raise StockVideoError("A stock clip exceeded the 180 MB download limit.")
                    output.write(chunk)
        if total < 1024:
            raise StockVideoError("Pexels returned an empty or invalid video file.")

    def render(
        self,
        title: str,
        script: str,
        output_path: Path,
        duration_seconds: float,
        portrait: bool,
        progress: Callable[[int], None] | None = None,
    ) -> list[dict]:
        if not self.api_key:
            raise StockVideoError("Set the free PEXELS_API_KEY Colab Secret to enable stock-footage mode.")
        if not math.isfinite(duration_seconds) or duration_seconds <= 0:
            raise StockVideoError("Narration duration estimate must be positive.")
        clip_seconds = 5
        count = min(MAX_CLIPS, max(1, math.ceil(duration_seconds / clip_seconds)))
        if math.ceil(duration_seconds / clip_seconds) > MAX_CLIPS:
            raise StockVideoError(f"Stock-footage mode is capped at {MAX_CLIPS} clips per job.")
        terms = build_search_terms(title, script, count)
        work_dir = output_path.parent / f"{output_path.stem}_stock"
        work_dir.mkdir(parents=True, exist_ok=True)
        rendered: list[Path] = []
        sources: list[dict] = []
        remaining = duration_seconds
        width, height = (480, 832) if portrait else (832, 480)

        for index, term in enumerate(terms):
            if remaining <= 0.05:
                break
            if progress:
                progress(8 + int(index * 72 / count))
            payload = self._search(term, portrait)
            selected = self._select_video(payload, portrait)
            if not selected:
                raise StockVideoError(f"No suitable {'portrait' if portrait else 'landscape'} stock clip found for: {term}")
            video, rendition = selected
            source_url = str(rendition["link"])
            raw_path = work_dir / f"raw_{index:02d}.mp4"
            clip_path = work_dir / f"clip_{index:02d}.mp4"
            self._download(source_url, raw_path)
            clip_duration = min(float(clip_seconds), remaining)
            subprocess.run(
                [
                    self.ffmpeg, "-y", "-i", str(raw_path), "-t", f"{clip_duration:.3f}",
                    "-vf", f"scale={width}:{height}:force_original_aspect_ratio=increase,crop={width}:{height},fps=24,setsar=1",
                    "-an", "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p",
                    "-movflags", "+faststart", str(clip_path),
                ],
                check=True, capture_output=True, text=True,
            )
            if not clip_path.is_file() or clip_path.stat().st_size < 1024:
                raise StockVideoError(f"FFmpeg failed to prepare stock clip {index + 1}.")
            rendered.append(clip_path)
            sources.append({
                "provider": self.provider_name,
                "asset_id": str(video.get("id") or ""),
                "source_page": str(video.get("url") or ""),
                "creator": str((video.get("user") or {}).get("name") or ""),
                "search_term": term,
            })
            remaining -= clip_duration
            raw_path.unlink(missing_ok=True)

        if remaining > 0.25 or not rendered:
            raise StockVideoError(f"Stock footage is short by {remaining:.1f} seconds.")
        concat_file = work_dir / "concat.txt"
        concat_file.write_text(
            "".join(f"file '{clip.as_posix()}'\n" for clip in rendered),
            encoding="utf-8",
        )
        subprocess.run(
            [
                self.ffmpeg, "-y", "-f", "concat", "-safe", "0", "-i", str(concat_file),
                "-t", f"{duration_seconds:.3f}", "-an", "-c:v", "libx264",
                "-preset", "veryfast", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
                str(output_path),
            ],
            check=True, capture_output=True, text=True,
        )
        if not output_path.is_file() or output_path.stat().st_size < 1024:
            raise StockVideoError("Stock-footage render did not produce a valid MP4.")
        output_path.with_suffix(".sources.json").write_text(
            json.dumps(sources, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        return sources

class PixabayStockEngine(PexelsStockEngine):
    """Pixabay video API adapter; uses the same bounded FFmpeg render pipeline."""
    provider_name = "pixabay"
    allowed_download_hosts = ("pixabay.com",)

    def __init__(self, api_key: str, ffmpeg: str | None = None, session: requests.Session | None = None):
        super().__init__(api_key, ffmpeg=ffmpeg, session=session)
        self.session.headers.pop("Authorization", None)

    def _search(self, query: str, portrait: bool) -> dict:
        response = self.session.get(
            PIXABAY_SEARCH_URL,
            params={
                "key": self.api_key, "q": query[:100], "per_page": 20,
                "safesearch": "true", "min_width": 360 if portrait else 640,
                "min_height": 640 if portrait else 360, "order": "popular",
            },
            timeout=(20, 45),
        )
        response.raise_for_status()
        payload = response.json()
        hits = payload.get("hits") if isinstance(payload, dict) else None
        if not isinstance(hits, list):
            raise StockVideoError("Pixabay returned an unsupported video-search response.")
        videos = []
        for hit in hits:
            if not isinstance(hit, dict):
                continue
            files = []
            for quality in ("large", "medium", "small", "tiny"):
                item = hit.get(quality)
                if isinstance(item, dict) and item.get("url"):
                    files.append({
                        "width": item.get("width"), "height": item.get("height"),
                        "link": item.get("url"),
                    })
            videos.append({
                "id": hit.get("id"), "duration": hit.get("duration"),
                "url": hit.get("pageURL"), "user": {"name": hit.get("user")},
                "video_files": files,
            })
        return {"videos": videos}


class CoverrStockEngine(PexelsStockEngine):
    """Coverr free Demo API adapter with required app-level attribution."""
    provider_name = "coverr"
    allowed_download_hosts = ("coverr.co",)

    def __init__(self, api_key: str, ffmpeg: str | None = None, session: requests.Session | None = None):
        super().__init__(api_key, ffmpeg=ffmpeg, session=session)
        self.session.headers.pop("Authorization", None)
        self.session.headers["x-api-key"] = self.api_key

    def _search(self, query: str, portrait: bool) -> dict:
        response = self.session.get(
            COVERR_SEARCH_URL,
            params={
                "query": query, "page": 0, "page_size": 20, "urls": "true",
                "filter": f"is_premium:false,is_vertical:{str(portrait).lower()}",
            },
            timeout=(20, 45),
        )
        response.raise_for_status()
        payload = response.json()
        hits = payload.get("hits") if isinstance(payload, dict) else None
        if not isinstance(hits, list):
            raise StockVideoError("Coverr returned an unsupported video-search response.")
        videos = []
        for hit in hits:
            if not isinstance(hit, dict):
                continue
            urls = hit.get("urls") if isinstance(hit.get("urls"), dict) else {}
            link = urls.get("mp4_download") or urls.get("mp4")
            if not link:
                continue
            width, height = hit.get("max_width"), hit.get("max_height")
            videos.append({
                "id": hit.get("id"), "duration": hit.get("duration"),
                "url": f"https://coverr.co/videos/{hit.get('id')}",
                "user": {"name": "Coverr"},
                "video_files": [{"width": width, "height": height, "link": link}],
            })
        return {"videos": videos}

