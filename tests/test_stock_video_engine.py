import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from kaggle.stock_video_engine import PexelsStockEngine, build_search_terms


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
