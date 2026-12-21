import unittest
from pathlib import Path
from unittest.mock import patch

from kaggle.media_pipeline import MediaPipelineError, assemble_narrated_video


class MediaPipelineTests(unittest.TestCase):
    @patch("kaggle.media_pipeline.probe_media")
    @patch("kaggle.media_pipeline._ffmpeg", return_value="ffmpeg")
    def test_rejects_short_visual_coverage(self, _ffmpeg, probe):
        probe.side_effect = [
            {"duration": 10.0, "width": 1920, "height": 1080, "has_audio": False},
            {"duration": 45.0, "has_audio": True},
        ]
        with self.assertRaisesRegex(MediaPipelineError, "shorter than narration"):
            assemble_narrated_video(Path("visual.mp4"), Path("voice.mp3"), Path("final.mp4"))

    @patch("kaggle.media_pipeline.probe_media")
    @patch("kaggle.media_pipeline._ffmpeg", return_value="ffmpeg")
    def test_rejects_invalid_music_level(self, _ffmpeg, probe):
        probe.side_effect = [
            {"duration": 60.0, "width": 1920, "height": 1080, "has_audio": False},
            {"duration": 55.0, "has_audio": True},
        ]
        with self.assertRaisesRegex(MediaPipelineError, "volume must"):
            assemble_narrated_video(Path("visual.mp4"), Path("voice.mp3"), Path("final.mp4"), music_volume=0.8)


if __name__ == "__main__":
    unittest.main()
