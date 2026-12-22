# NOSHAAB Studio — Google Colab GPU video engine

The optional stock-footage workflow is inspired by [MoneyPrinterTurbo](https://github.com/harry0703/MoneyPrinterTurbo), an MIT-licensed open-source project. NOSHAAB implements independent Coverr, Pixabay, and Pexels provider adapters with a shared FFmpeg renderer rather than bundling MoneyPrinterTurbo's full Streamlit/Python application into the Render API.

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
6. For `shorts` and `long_video`, automatically prefers Coverr, then Pixabay, then Pexels when the corresponding API key is configured; otherwise it keeps the existing Wan 2.1 GPU renderer. Narration uses free Edge TTS first and falls back to local eSpeak-NG, then Whisper creates timed SRT captions and FFmpeg assembles the final H.264/AAC MP4.
7. Validates the final media metadata and uploads it to the private Studio media library. The API rejects short-video/long-video uploads without the required dimensions and audio stream.

### One-time secure setup

- Render API must contain `PRODUCTION_WORKER_TOKEN` (the current Render service environment lists this key).
- Add the exact same value to Google Colab → Secrets as `PRODUCTION_WORKER_TOKEN`, and enable notebook access to that secret.
- Recommended: create a free Coverr Demo app and add its key as `COVERR_API_KEY` in Colab Secrets; Demo tier allows 50 requests/hour. Coverr requires a visible “Videos by Coverr” credit link in the app. See https://coverr.co/developers.
- Alternative: create a free Pixabay API key at https://pixabay.com/api/docs/ and add it as `PIXABAY_API_KEY` in Colab Secrets. Pixabay requests should be cached for 24 hours and must not be used for systematic mass downloads.
- Optional existing Pexels keys can be added as `PEXELS_API_KEY`; new Pexels key issuance is currently paused.
- Enable notebook access for each configured secret. The worker prefers Coverr, then Pixabay, then Pexels. If none is configured, Wan remains the video engine.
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
- Narration prefers free, keyless Edge TTS (Urdu `ur-PK-UzmaNeural`, English `en-US-AriaNeural`) and falls back to local eSpeak-NG if Edge TTS is unavailable. Voice availability and network access can vary.
- Whisper generates timed SRT subtitles; FFmpeg burns captions into the final MP4 and muxes narration.
- Background music is omitted unless a licensed music file is explicitly configured.
- Character lip-sync is not implemented or claimed.
- Coverr and Pixabay stock footage are available through free API tiers with provider rate limits and licensing conditions; Pexels requires a free API key, but new key issuance is currently paused. Edge TTS does not require paid video-generation credits. Wan remains an open model requiring GPU compute; free GPU availability is not guaranteed.

## Validation status

Repository code and notebook structure can be validated by GitHub CI. A genuine production run is only confirmed when Colab allocates a GPU, Wan inference completes, the worker authenticates and claims a queued job, and the final MP4 is uploaded and passes server-side media validation. GitHub CI cannot prove that an external Colab session ran.
