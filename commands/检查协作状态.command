#!/bin/bash
set -euo pipefail
script="$HOME/.codex/skills/gemini-collab/scripts/doctor.py"
if [[ ! -r "$script" ]]; then
  echo "找不到当前版本的 Gemini 协作工具。请在 Codex 插件页检查 Gemini 协作和 gemini-collab。"
  exit 1
fi
exec /usr/bin/python3 -I "$script"
