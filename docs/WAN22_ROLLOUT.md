# NOSHAAB Studio — Wan 2.2 rollout

## Current architecture

- Website/API: existing NOSHAAB Studio on Render.
- Queue: authenticated production job queue in the existing API.
- GPU worker: Kaggle notebook; temporary, quota-limited sessions.
- Media: worker uploads completed output to the existing private Media Library.
- Publishing: remains separate and owner-approved; rights checks remain mandatory.

## Wan 2.2 checkpoint

The worker defaults to `Wan-AI/Wan2.2-TI2V-5B-Diffusers`. Override with `NOSHAAB_WAN_MODEL_ID` only after validating a compatible Diffusers pipeline. The worker uses CUDA and model CPU offload where supported. This does not guarantee the checkpoint will fit a Kaggle T4: GPU memory, host RAM, current Diffusers support, internet access and Kaggle quota all affect the run. The notebook prints the actual GPU before starting.

## Kaggle setup

1. Open `kaggle/noshaabstudio_wan22_kaggle.ipynb` in Kaggle.
2. Enable Internet and select an available GPU accelerator.
3. Add Kaggle Notebook Secret `NOSHAAB_WORKER_TOKEN` matching Render's `PRODUCTION_WORKER_TOKEN`. Never place the token in source code.
4. Run the GPU report cell first. If the runtime has no CUDA GPU, stop; do not install the model.
5. Run dependency setup, then start the worker cell.
6. Queue a test visual/short from the Studio only after the worker authenticates. Monitor the API job progress and Media Library.
7. When Kaggle disconnects, queued jobs remain queued; restart the notebook to resume polling. Kaggle is not a permanent server and cannot guarantee uninterrupted processing.

## Safety and limits

- No paid APIs or subscriptions are required by this worker path.
- Text-to-video and image-to-video now share the TI2V-5B queue path. Image input is resized/compressed in the browser, embedded in the private story payload, decoded by the worker, and passed as the first-shot reference image. This path still requires a real Kaggle GPU generation test before it can be called production-verified.
- Existing unknown/uncleared rights records remain blocked from export/publishing.
- YouTube publishing continues to require owner approval.
- Never bypass Content ID, DRM, watermarks, or licensing requirements.

## Studio tools\n\n- Generate panel: text-to-video and image-to-video, Shorts and landscape long-form job selection.\n- Voice Studio: standalone narration job using the free worker TTS path.\n- Video Editor: embeds the existing rights-aware browser Shorts editor for trimming/cropping and captions.\n- Final long-form/Shorts worker pipeline: narration, Whisper subtitles, FFmpeg muxing and a synthesized original ambient music bed (no third-party music samples).\n- Queue panel: automatic refresh of job status and progress.\n\n## Acceptance tests

- Python syntax check for worker modules.
- Notebook JSON parse.
- TypeScript production build.
- Worker token auth check from Kaggle.
- GPU smoke test reports actual accelerator/VRAM.
- Test generation creates a non-empty MP4, uploads to Media Library, and updates job to completed.
- Failure path records a useful error and leaves unrelated queued jobs intact.
- Private/unlisted YouTube upload only after rights clearance and owner approval.

## Rollout status

This branch is development only. Do not deploy it to production until all acceptance tests pass and a reviewed PR is merged.
