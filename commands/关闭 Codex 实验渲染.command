#!/bin/bash
set -euo pipefail
tool="/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
if [[ ! -x "$tool" ]]; then tool="$(command -v codex || true)"; fi
if [[ -z "$tool" ]]; then echo "未找到 Codex CLI，请检查 ChatGPT 应用安装位置。"; exit 1; fi
"$tool" features disable enable_mcp_apps
"$tool" features list | grep '^enable_mcp_apps '
echo "已关闭全局 MCP 实验渲染。插件、项目、Skill 和协作记录均保留。"
echo "若界面尚未更新，先保存工作，关闭并重新打开 Codex。"
