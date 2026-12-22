# NOSHAAB STUDIO — free-first kids production architecture

## Product workflow

The creator selects a topic. NOSHAAB STUDIO coordinates these stages:

1. Topic and brief — creator-owned topic selection, language, age group, duration and visual style.
2. Original script and lyrics — use the existing server-side free script-generation route. Prompts must request original wording and an original music brief; do not reproduce existing commercial recordings, arrangements or lyrics.
3. Storyboard — derive scene beats, character bible, visual prompts, action and camera direction.
4. Image generation — ComfyUI with an open image model on an available user-authorized free GPU session.
5. Video generation — Wan 2.1 open model on an available GPU session. The model is not a hosted free API and needs GPU memory/time.
6. Voice and music — Piper/Kokoro TTS for spoken narration where supported; a separate open-source singing/vocal model and original music generation pipeline is required for nursery-rhyme singing. Browser speechSynthesis is preview only and is not an exported voice asset.
7. Editing — FFmpeg assembles generated scenes, voice, original music, captions and transitions; final delivery should be MP4 with verified audio/video streams and dimensions.
8. Thumbnail and SEO — generate a thumbnail asset and metadata, with owner review.
9. Publishing — existing YouTube OAuth and approval-gated publishing flow. Upload only after explicit owner approval.

## Cost and access policy

- No paid API, paid subscription, credit purchase, paid GPU, or hidden billing is allowed by default.
- Open-source software is not the same as free compute. ComfyUI, Wan, TTS and FFmpeg require compute; GPU availability and quotas are external constraints.
- Do not call a paid provider or consume paid credits. Do not add billing credentials.
- Never label a queued job as complete. A completed job must have a stored output asset and pass media validation/playback.
- Kaggle notebook execution is manual in the current deployment. The Render API does not automatically start a Kaggle GPU session. A compatible worker must be running and authenticated before queued jobs can complete.
- The current Kids Studio screen uses the existing script service, creates a local storyboard, saves a story, and queues visuals, voice, long-video and thumbnail jobs. It does not claim to have generated the final images, singing, or video until the worker produces and stores validated media.

## Current service map

| Responsibility | Current implementation | Status / constraint |
|---|---|---|
| Script generation | Existing server `POST /generate` route | Configured free script route; subject to service availability |
| Storyboard | Kids Studio scene planner | Available in the web app |
| Image generation | ComfyUI / open image model | GPU worker integration required |
| Video generation | Wan 2.1 prototype | GPU worker integration and live execution required |
| Spoken voice | Existing worker voice pipeline / Piper or Kokoro target | Downloadable output must be verified |
| Singing | Separate open-source singing model required | Not yet verified end-to-end |
| Editing | FFmpeg in worker | Must verify final MP4 output |
| Thumbnail and SEO | Existing metadata route + worker thumbnail job | Thumbnail generation needs worker |
| Publishing | Existing owner-approved YouTube review flow | Requires configured OAuth credentials and connected channel |

## Acceptance tests

- Generate an original kids script for a selected topic.
- Verify every scene includes a stable character description, action, camera direction and visual prompt.
- Save the story to the cloud and confirm four production jobs are created.
- Confirm worker claims jobs, updates progress, retries safely and records actionable failures.
- Verify scene images and voice files exist before editing.
- Verify final MP4 is playable in Chromium, has video and audio streams, positive duration and expected aspect ratio.
- Verify thumbnail is a real image asset and metadata is editable.
- Confirm no upload happens before owner approval.
- Confirm no external paid provider, credit balance, or billing account is invoked.
