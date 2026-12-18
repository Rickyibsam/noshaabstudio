# Kaggle GPU queue worker

This worker connects the Studio production queue to a temporary Kaggle GPU notebook. It is intentionally not an always-on service: free Kaggle GPU sessions are quota-limited and stop when the notebook session ends.

## One-time secure setup

1. On the Render API service, add an environment variable named `PRODUCTION_WORKER_TOKEN` with a long random secret (at least 32 random bytes). Keep it private.
2. In Kaggle, open the notebook's **Add-ons → Secrets** and add a secret named `NOSHAAB_WORKER_TOKEN` with the exact same value. Do not place the value in notebook code or GitHub.
3. Confirm the API service has deployed with the environment variable set.
4. Import `kaggle/noshaabstudio_queue_worker.ipynb` into Kaggle, enable Internet and a GPU accelerator, then run all cells.

## What it processes

The worker claims `visuals`, `long_video`, `shorts`, `voice`, and `thumbnail` jobs. Video uses the open Wan 2.1 model on a Kaggle GPU; voice uses local `espeak-ng` synthesis (quality and Urdu voice availability vary); thumbnails use a local Pillow title-card renderer. Publishing remains separate because each platform requires approved OAuth scopes, account selection and platform-specific upload flows. Queue claiming is atomic, and jobs with no worker heartbeat for four hours are returned to the queue.

The worker loads the open Wan 2.1 T2V 1.3B Diffusers model, renders one MP4 per claimed story job, and reports running/completed/failed state to Studio. Generated MP4, MP3 and PNG assets are uploaded into the private `media_assets` library table in Neon Postgres and are also retained in `/kaggle/working/noshaabstudio/` for notebook download. The backend limits each upload to 100 MB. Media is workspace-scoped and can be retrieved through the authenticated `/media` API.

## Limits and safety

- No paid GPU or paid AI API is used by this worker.
- Kaggle free GPU availability, runtime duration, internet access and quotas are controlled by Kaggle and can change.
- Never commit worker secrets, Kaggle API tokens, OAuth credentials or database URLs.
- The first model run downloads large weights and can take a long time.
- Voice output is a basic offline synthesized voice, not a premium neural voice clone. Verify pronunciation, especially for Urdu.
- Wan 2.1 output is experimental. Review generated media and model terms before commercial use.
