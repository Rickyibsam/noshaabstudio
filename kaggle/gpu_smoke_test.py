"""Minimal Kaggle notebook GPU smoke test for Noshaab Studio.

Open this file in a Kaggle Notebook, select GPU in Notebook options, and run it.
It verifies the runtime only; it does not download models or start paid services.
"""
import json
import os
import platform
import sys

report = {
    "python": sys.version.split()[0],
    "platform": platform.platform(),
    "kaggle_runtime": bool(os.getenv("KAGGLE_KERNEL_RUN_TYPE")),
    "gpu_available": False,
    "gpu_name": None,
    "gpu_count": 0,
    "gpu_memory_gb": None,
    "torch_version": None,
    "status": "cpu_only",
}

try:
    import torch
    report["torch_version"] = torch.__version__
    report["gpu_available"] = torch.cuda.is_available()
    if report["gpu_available"]:
        report["gpu_count"] = torch.cuda.device_count()
        report["gpu_name"] = torch.cuda.get_device_name(0)
        props = torch.cuda.get_device_properties(0)
        report["gpu_memory_gb"] = round(props.total_memory / (1024 ** 3), 2)
        report["status"] = "gpu_ready"
except Exception as exc:
    report["torch_error"] = type(exc).__name__

print(json.dumps(report, indent=2))
assert report["gpu_available"], (
    "GPU not detected. In Kaggle Notebook: Settings / Notebook options / Accelerator / GPU, "
    "then restart the session and run this cell again."
)
