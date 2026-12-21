"""Select static UI metadata once. The web panel follows its live host locale."""

import os
import re
import subprocess


def system_language():
    override = os.getenv("ORCA_LANGUAGE")
    if override in ("zh-CN", "en"):
        return override
    # A macOS login shell may use en_US.UTF-8 even on a Chinese desktop.
    try:
        raw = subprocess.check_output(
            ["/usr/bin/defaults", "read", "-g", "AppleLanguages"],
            text=True,
            stdin=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=2,
        )
        first = re.search(r"[a-zA-Z]+", raw)
        if first:
            return "zh-CN" if first[0].lower() == "zh" else "en"
    except (OSError, subprocess.SubprocessError):
        pass
    locale = os.getenv("LC_ALL") or os.getenv("LC_MESSAGES") or os.getenv("LANG", "")
    return "zh-CN" if locale.lower().startswith("zh") else "en"
