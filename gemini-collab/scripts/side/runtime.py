"""Small shared constants and input checks for the CLI and local service."""

import os
from pathlib import Path
import re

VERSION = "3.7.0"
HOME = Path.home()
ROOT = Path(os.environ.get("DUO_DATA", HOME / "Library/Application Support/Orca Duo"))
ACCESS = ROOT / "sidecar.json"
SENSITIVE = re.compile(
    r'-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----|(?:sk-[A-Za-z0-9_-]{22,}|gh[pousr]_[A-Za-z0-9_]{24,}|github_pat_[\w]{24,}|AIza[\w-]{30,})|(?i:\b(?:authorization\s*:\s*bearer|password|client_secret|api[_-]?key|access[_-]?token|refresh[_-]?token)\s*(?::|=|\s)\s*["\x27]?[^\s"{}\x27]{12,})'
)
LIMIT = 48000


def validate_text(s, cap=LIMIT):
    if (
        not isinstance(s, str)
        or not 0 < len(s.strip()) <= cap
        or len(s) > cap
        or "\x00" in s
    ):
        raise ValueError("文本为空或超出 %d 字，请选择必要片段。" % cap)
    if SENSITIVE.search(s):
        raise ValueError("检测到可能的凭据，请先删除或匿名化相关片段。")
    return s


def clean_env():
    keep = "HOME USER TMPDIR SHELL PATH LOGNAME LANG LC_ALL SSL_CERT_FILE HTTP_PROXY HTTPS_PROXY ALL_PROXY NO_PROXY http_proxy https_proxy all_proxy no_proxy".split()
    env = {k: v for k, v in os.environ.items() if k in keep}
    env["PATH"] = (
        str(HOME / ".local/bin")
        + ":/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"
    )
    return env
