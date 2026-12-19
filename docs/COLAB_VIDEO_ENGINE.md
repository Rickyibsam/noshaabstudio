# Noshaab Studio — Google Colab video engine

The Colab-first Wan 2.1 notebook is:

- [Open notebook in Google Colab](https://colab.research.google.com/github/Rickyibsam/noshaabstudio/blob/main/colab/noshaabstudio_wan_t2v_colab.ipynb)
- Repository file: `colab/noshaabstudio_wan_t2v_colab.ipynb`

## Run

1. Open the notebook using the Colab link above.
2. In Colab choose **Runtime → Change runtime type → T4 GPU** (or another GPU offered to the account), then Save.
3. Run all cells from top to bottom.
4. Change `PROMPT`, `FRAMES`, and `STEPS` in the configuration cell as needed.
5. The final cell downloads `noshaabstudio-output.mp4`.

## Requirements and limits

- Uses `Wan-AI/Wan2.1-T2V-1.3B-Diffusers` through Diffusers.
- No Kaggle, paid API, Seedance, or platform credentials are required.
- The public model weights and Python packages are downloaded at runtime; Internet access is needed.
- A GPU runtime is required. Google Colab free GPU availability, quotas, and session duration are controlled by Google and are not guaranteed.
- First-time model download can take several GB of storage and time.
- If GPU memory is insufficient, restart the runtime and reduce frames and inference steps. Do not purchase credits.
- Output is written to temporary `/content/noshaabstudio-output.mp4` and downloaded through the browser.
- This is a manually started, temporary generation notebook, **not** an always-on production queue worker. Connecting a GitHub repository to Colab does not automatically start GPU inference or connect the notebook to the Studio's production queue.

## Honest validation status

The notebook structure and repository changes are prepared in GitHub. Actual Wan inference is only verified after a successful run in a live Colab GPU session; GitHub CI cannot prove that Google has allocated a GPU or that model inference completed.


## Optional Studio API queue worker

The notebook includes an optional worker cell after model loading and standalone generation. It is disabled by default. To connect it:

1. Configure the same `PRODUCTION_WORKER_TOKEN` as a secret on the Render API service and in Colab Secrets. Do not commit or paste the token into notebook code.
2. Run the install, GPU check, configuration, and model-load cells.
3. Set `RUN_API_WORKER = True` in the optional worker cell and run that cell only when a real queued job is ready to be claimed.
4. The worker claims one `shorts` or `long_video` job, generates one Wan clip, uploads raw MP4 bytes, and reports completion.

This is an initial integration, not a complete production video pipeline: multi-scene long-form assembly, narration, music, SFX, retries/lease heartbeats, and continuous worker availability are not implemented. Do not enable it until the Render worker token is configured and an appropriate test job is queued.
