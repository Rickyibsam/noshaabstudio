# Kaggle GPU queue worker

This worker connects the Studio production queue to a temporary Kaggle GPU notebook. It is intentionally not an always-on service: free Kaggle GPU sessions are quota-limited and stop when the notebook session ends.

## One-time secure setup

1. On the Render API service, add an environment variable named `PRODUCTION_WORKER_TOKEN` with a long random secret (at least 32 random bytes). Keep it private.
2. In Kaggle, open the notebook's **Add-ons → Secrets** and add a secret named `NOSHAAB_WORKER_TOKEN` with the exact same value. Do not place the value in notebook code or GitHub.
3. Confirm the API service has deployed with the environment variable set.
4. Import `kaggle/noshaabstudio_queue_worker.ipynb` into Kaggle, enable Internet and a GPU accelerator, then run all cells.

## What it processes

The current worker claims only `visuals`, `long_video`, and `shorts` jobs. Voice, thumbnail and publish jobs remain queued until their own workers are implemented. Queue claiming is atomic, so two worker sessions will not claim the same queued job.

The worker loads the open Wan 2.1 T2V 1.3B Diffusers model, renders one MP4 per claimed story job, and reports running/completed/failed state to Studio. Generated MP4 files are currently saved in the Kaggle notebook output directory `/kaggle/working/noshaabstudio/`; they are not yet copied into the Studio media library. Download the output from the Kaggle notebook after generation.

## Limits and safety

- No paid GPU or paid AI API is used by this worker.
- Kaggle free GPU availability, runtime duration, internet access and quotas are controlled by Kaggle and can change.
- Never commit worker secrets, Kaggle API tokens, OAuth credentials or database URLs.
- The first model run downloads large weights and can take a long time.
- Wan 2.1 output is experimental. Review generated media and model terms before commercial use.
