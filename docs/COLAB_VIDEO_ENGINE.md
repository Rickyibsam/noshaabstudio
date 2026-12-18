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
