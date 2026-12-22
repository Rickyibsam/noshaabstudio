# NOSHAAB Studio — Google Colab GPU video engine

## Production queue worker (recommended)

Use the production-ready Colab notebook:

- [Open NOSHAAB Studio Colab queue worker](https://colab.research.google.com/github/Rickyibsam/noshaabstudio/blob/main/colab/noshaabstudio_colab_queue_worker.ipynb)
- Repository notebook: `colab/noshaabstudio_colab_queue_worker.ipynb`

This notebook runs the same queue pipeline as the Kaggle worker, adapted for Google Colab Secrets and paths:

1. Checks that a CUDA GPU is attached.
2. Clones the current public repository and installs open-source dependencies.
3. Reads `PRODUCTION_WORKER_TOKEN` from Colab Secrets (never from notebook source).
4. Calls the API worker-authentication endpoint before claiming any job.
5. Claims at most one queued job by default.
6. For `shorts` and `long_video`, generates multiple Wan 2.1 shots, creates local eSpeak-NG narration, generates timed Whisper SRT captions, and assembles a final H.264/AAC MP4 with FFmpeg.
7. Validates the final media metadata and uploads it to the private Studio media library. The API rejects short-video/long-video uploads without the required dimensions and audio stream.

### One-time secure setup

- Render API must contain `PRODUCTION_WORKER_TOKEN` (the current Render service environment lists this key).
- Add the exact same value to Google Colab → Secrets as `PRODUCTION_WORKER_TOKEN`, and enable notebook access to that secret.
- Never paste the token in a cell, notebook output, GitHub, or chat.
- Open the notebook, select a GPU runtime, and run the cells top to bottom.
- Queue one `shorts` or `long_video` job in NOSHAAB Studio before running the final worker cell.

Colab GPU availability, quota, and session length are controlled by Google. A connected GitHub repository does not allocate a GPU or start a Colab runtime automatically.

## Standalone Wan test notebook

The original standalone inference notebook remains available:

- [Open standalone Wan 2.1 notebook](https://colab.research.google.com/github/Rickyibsam/noshaabstudio/blob/main/colab/noshaabstudio_wan_t2v_colab.ipynb)
- It creates a short raw Wan MP4 for model/inference experiments. It is not the production queue worker and does not add narration or subtitles.

## Media and voice limitations

- Wan 2.1 T2V 1.3B is the open video model; inference requires a GPU and several GB of model downloads.
- Narration uses local eSpeak-NG. It is functional synthetic speech, not premium natural voice acting.
- Whisper generates timed SRT subtitles; FFmpeg burns captions into the final MP4 and muxes narration.
- Background music is omitted unless a licensed music file is explicitly configured.
- Character lip-sync is not implemented or claimed.
- No paid video API or credits are required. Free GPU availability is not guaranteed.

## Validation status

Repository code and notebook structure can be validated by GitHub CI. A genuine production run is only confirmed when Colab allocates a GPU, Wan inference completes, the worker authenticates and claims a queued job, and the final MP4 is uploaded and passes server-side media validation. GitHub CI cannot prove that an external Colab session ran.
