import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from kaggle.stock_video_engine import CoverrStockEngine, PixabayStockEngine, PexelsStockEngine, build_search_terms


class StockVideoEngineTests(unittest.TestCase):
    def test_builds_search_terms_from_story_context(self):
        terms = build_search_terms(
            "The Lost Puppy",
            "A small puppy walks through a green forest. The puppy finds a warm home.",
            2,
        )
        self.assertEqual(len(terms), 2)
        self.assertIn("puppy", terms[0])
        self.assertNotEqual(terms[0], terms[1])

    def test_selects_smallest_usable_portrait_rendition(self):
        payload = {
            "videos": [{
                "id": 123,
                "duration": 8,
                "url": "https://www.pexels.com/video/example-123/",
                "video_files": [
                    {"width": 1920, "height": 1080, "link": "https://videos.pexels.com/landscape.mp4"},
                    {"width": 720, "height": 1280, "link": "https://videos.pexels.com/portrait-small.mp4"},
                    {"width": 1080, "height": 1920, "link": "https://videos.pexels.com/portrait-large.mp4"},
                ],
            }]
        }
        selected = PexelsStockEngine._select_video(payload, portrait=True)
        self.assertIsNotNone(selected)
        self.assertEqual(selected[1]["width"], 720)
        self.assertEqual(selected[1]["height"], 1280)

    @patch("kaggle.stock_video_engine.requests.get")
    def test_download_does_not_forward_pexels_api_key_to_cdn(self, get):
        response = get.return_value.__enter__.return_value
        response.iter_content.return_value = [b"x" * 2048]
        engine = PexelsStockEngine("private-pexels-key")
        with tempfile.TemporaryDirectory() as directory:
            destination = Path(directory) / "clip.mp4"
            engine._download("https://videos.pexels.com/clip.mp4", destination)
        self.assertNotIn("headers", get.call_args.kwargs)
        self.assertNotIn("private-pexels-key", str(get.call_args))


    @patch("kaggle.stock_video_engine.requests.Session.get")
    def test_pixabay_normalizes_video_renditions(self, get):
        get.return_value.json.return_value = {"hits": [{
            "id": 42, "duration": 12, "pageURL": "https://pixabay.com/videos/example-42/",
            "user": "creator",
            "large": {"width": 1920, "height": 1080, "url": "https://cdn.pixabay.com/video/clip.mp4"},
        }]}
        engine = PixabayStockEngine("pixabay-secret")
        payload = engine._search("ocean waves", portrait=False)
        selected = engine._select_video(payload, portrait=False)
        self.assertEqual(selected[0]["id"], 42)
        self.assertEqual(selected[1]["width"], 1920)
        self.assertNotIn("Authorization", engine.session.headers)

    @patch("kaggle.stock_video_engine.requests.Session.get")
    def test_coverr_normalizes_signed_download_url(self, get):
        get.return_value.json.return_value = {"hits": [{
            "id": "abc123", "duration": 11, "max_width": 1920, "max_height": 1080,
            "urls": {"mp4_download": "https://storage.coverr.co/videos/abc123?token=signed"},
        }]}
        engine = CoverrStockEngine("coverr-secret")
        payload = engine._search("ocean waves", portrait=False)
        selected = engine._select_video(payload, portrait=False)
        self.assertEqual(selected[0]["id"], "abc123")
        self.assertEqual(selected[1]["link"], "https://storage.coverr.co/videos/abc123?token=signed")
        self.assertEqual(engine.session.headers["x-api-key"], "coverr-secret")
        self.assertNotIn("Authorization", engine.session.headers)

    def test_rejects_wrong_orientation(self):
        payload = {
            "videos": [{
                "duration": 9,
                "video_files": [
                    {"width": 1920, "height": 1080, "link": "https://videos.pexels.com/landscape.mp4"}
                ],
            }]
        }
        self.assertIsNone(PexelsStockEngine._select_video(payload, portrait=True))


if __name__ == "__main__":
    unittest.main()
