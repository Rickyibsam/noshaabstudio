# Noshaab Studio — Unified Free AI Video Toolchain

This is the implementation target for the single NOSHAAB STUDIO web hub. It is not a promise of unlimited free GPU or guaranteed viral results.

## Product workflow

Research and topic scoring → original script and storyboard → duration-based Wan scene generation → narration → Whisper-timed subtitles → optional licensed music bed → validated FFmpeg export → private media library → owner review → YouTube upload/schedule → analytics and next-video recommendations.

## Free/open-source provider strategy

| Capability | Primary | Fallback / notes |
|---|---|---|
| Script, SEO, topic analysis | Existing anonymous Qwen-compatible endpoint | Provider adapter; anonymous endpoint can rate-limit or change |
| AI video scenes | Wan 2.1 on Kaggle GPU | Other open-weight models only after VRAM/licence/quality tests |
| Narration | Kokoro TTS where language model is available | espeak-ng is a low-quality emergency fallback, not a premium voice |
| Speech recognition/captions | Whisper | SRT must be reviewed for names and Urdu spelling |
| Editing and audio mix | FFmpeg | Open-source and reproducible |
| Thumbnails | Pillow/template renderer | Generated/curated image plus legible text |
| Music and SFX | YouTube Audio Library | Check attribution and usage terms for each track |
| Upload and analytics | YouTube Data API + YouTube Analytics API | OAuth verification, scopes and quota limits apply |
| GPU execution | Kaggle free notebook sessions | Temporary, quota-limited; never treated as an always-on worker |

## Output profiles

- Shorts: vertical 9:16, target 1080×1920, strong first-second hook, readable captions and compressed narration.
- Documentary: landscape 16:9, target 1920×1080, chapters, sourced visuals, maps/charts, narration and deliberate pacing.
- A target duration is a production requirement, not a field to fake. The renderer must reject exports when scene coverage is shorter than narration. It must not loop a few AI shots to pretend it made a documentary.

## Quality gates

1. Verify MP4 container, video codec, dimensions, duration and decodable first/last frames.
2. Verify narration stream exists and covers the intended story.
3. Mix narration with optional background music at a controlled lower level.
4. Attach or burn subtitles; preserve an editable SRT asset.
5. Keep source/asset provenance and licensing notes with the project.
6. Store export privately and require an owner to review the exact asset and metadata before any upload.

## Constraints

- Free Kaggle GPU availability and session length are not guaranteed.
- An anonymous AI endpoint may rate-limit or become unavailable.
- Open-source model weights may have separate licences and substantial download/VRAM requirements.
- High-quality English and Urdu voices need separate listening QA; espeak-ng is not a quality substitute for Kokoro.
- No third-party platform upload should happen without the connected account's valid OAuth permission and explicit owner approval.
- Facebook, Instagram, TikTok and Bilibili publishing are separate integrations; do not mark them complete until each platform's approved API and live test pass.

## Acceptance tests

- A Shorts render passes 9:16 dimension and audio/caption checks.
- A documentary render meets its requested duration with scene coverage, not repeated placeholder footage.
- An intentionally short visual sequence is rejected when narration is longer.
- The final MP4 has valid video and audio streams and can be decoded.
- Upload remains blocked until the owner approves the exact asset, channel and metadata.


## Current worker integration status (2026-12-21)

The feature branch wires the existing FFmpeg media validator into the Kaggle video-job path. For Shorts and long-video jobs it now plans distinct shots from estimated narration length, generates narration, creates timestamped Whisper SRT captions, and muxes them into a validated final MP4. A licensed music file can be supplied through `NOSHAAB_MUSIC_PATH`; without one the render intentionally exports narration and captions only. The scene count is bounded by `NOSHAAB_MAX_SCENES` (default 96), and the quality gate rejects any script whose narration outlasts the generated footage. This is an integration improvement, not proof of a live GPU render or a guaranteed multi-minute documentary on every free Kaggle session.
