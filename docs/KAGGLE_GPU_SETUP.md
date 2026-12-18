# Noshaab Studio — Kaggle GPU foundation

## What is configured

- Render backend reads `KAGGLE_API_TOKEN` only from its server environment.
- Authenticated endpoint: `GET /kaggle/status`.
- The endpoint checks Kaggle's official MCP endpoint with a read-only notebook-profile query.
- The frontend Settings page exposes a **Check Kaggle connection** action.
- The status check does not create, start, stop, or modify a Kaggle notebook session.

## Kaggle GPU smoke test

1. Open [Kaggle Notebooks](https://www.kaggle.com/code).
2. Create a new notebook.
3. In Notebook options, set **Accelerator** to **GPU** (if the account is eligible and a GPU is available).
4. Copy the contents of `kaggle/gpu_smoke_test.py` into a notebook cell and run it.
5. Confirm the report says `"status": "gpu_ready"` and shows the GPU name and memory.

A successful API authentication check does not prove that a GPU session is available. Kaggle free GPU access is quota- and availability-limited, and notebook sessions are temporary. Do not treat a Kaggle notebook as a permanent production inference server.

## Security and cost guardrails

- Never commit `KAGGLE_API_TOKEN`, notebook secrets, or other credentials.
- Never return the token to the browser or include it in logs.
- Do not download large model weights or run video generation until the GPU smoke test passes and the model's license/resource requirements are reviewed.
- Keep experiments within Kaggle's free notebook limits. No paid GPU or credits are enabled by this integration.

## Status values

- `not_configured`: backend environment variable is missing.
- `connected`: Kaggle API authentication check succeeded.
- `unauthorized`: Kaggle rejected the credentials or access.
- `check_failed`: Kaggle responded but the authenticated check did not succeed.
- `unreachable`: the Kaggle endpoint could not be reached.
