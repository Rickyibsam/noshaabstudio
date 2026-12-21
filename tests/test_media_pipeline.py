import unittest
from pathlib import Path
from unittest.mock import patch

from kaggle.media_pipeline import MediaPipelineError, assemble_narrated_video
from kaggle.queue_worker import format_srt


class MediaPipelineTests(unittest.TestCase):
    def test_formats_whisper_segments_as_valid_srt(self):
        rendered = format_srt([
            {"start": 0.0, "end": 1.25, "text": "Hello   world"},
            {"start": 1.25, "end": 2.5, "text": "اردو captions"},
        ])
        self.assertIn("00:00:00,000 --> 00:00:01,250", rendered)
        self.assertIn("Hello world", rendered)
        self.assertIn("اردو captions", rendered)
        self.assertEqual(rendered.count("-->"), 2)
        self.assertTrue(rendered.endswith("\n"))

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

    
    @patch("kaggle.media_pipeline.subprocess.run")
    @patch("kaggle.media_pipeline.probe_media")
    @patch("kaggle.media_pipeline._ffmpeg", return_value="ffmpeg")
    def test_exports_requested_shorts_dimensions(self, _ffmpeg, probe, run):
        probe.side_effect = [
            {"duration": 60.0, "width": 480, "height": 832, "has_audio": False},
            {"duration": 55.0, "has_audio": True},
            {"duration": 55.0, "width": 1080, "height": 1920, "has_audio": True},
        ]
        report = assemble_narrated_video(
            Path("visual.mp4"), Path("voice.mp3"), Path("final.mp4"),
            output_size=(1080, 1920),
        )
        filter_graph = run.call_args.args[0][run.call_args.args[0].index("-filter_complex") + 1]
        self.assertIn("scale=1080:1920", filter_graph)
        self.assertIn("pad=1080:1920", filter_graph)
        self.assertEqual(report["width"], 1080)
        self.assertEqual(report["height"], 1920)


if __name__ == "__main__":
    unittest.main()
