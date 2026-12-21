#!/usr/bin/python3
"""Local, read-only checks. Never starts a conversation, runtime, or panel service."""
import http.client
import json
from pathlib import Path
import plistlib
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True
HOME = Path.home()
WORK = HOME / "Library/Application Support/Orca Duo"
APP = HOME / "Applications/Orca Duo.app"
BUNDLED = Path(
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
)
CLI = BUNDLED if BUNDLED.is_file() else shutil.which("codex")
AGY = HOME / ".local/bin/agy"
VERSION = "3.6.0"


def local(*cmd):
    try:
        p = subprocess.run(
            list(map(str, cmd)),
            stdin=subprocess.DEVNULL,
            capture_output=True,
            timeout=9,
            text=True,
            errors="replace",
            cwd=HOME,
        )
        return p.stdout.strip() if not p.returncode else None
    except (OSError, subprocess.TimeoutExpired):
        return None


def health():
    file = WORK / "sidecar.json"
    if not file.is_file():
        return "待启动，下次打开面板时自动连接"
    try:
        if file.is_symlink() or file.stat().st_mode & 0o077:
            return "本地连接配置权限异常，已跳过连接"
        entry = json.loads(file.read_text())
        c = http.client.HTTPConnection("127.0.0.1", int(entry["port"]), timeout=2)
        try:
            c.request(
                "POST",
                "/control",
                json.dumps(dict(op="ping", client=VERSION)).encode(),
                {"Content-Type": "application/json", "X-Duo-Key": entry["key"]},
            )
            result = json.loads(c.getresponse().read(1024))["data"]
            if result["version"] != VERSION:
                return "版本未同步，请先保存工作再重新打开"
            native = result.get("native", {})
            stage = next(
                (
                    label
                    for key, label in [
                        ("interactive", "收到过面板操作"),
                        ("rendered", "收到过可见界面回执"),
                        ("connected", "已连接，未确认显示"),
                        ("bound", "工具已调用，尚未连接界面"),
                    ]
                    if native.get(key)
                ),
                "未收到原生调用",
            )
            return (
                "在线\n原生界面（本机）   正在显示 %d 个 · %s\n                  仅统计本次服务启动后近 24 小时的连接"
                % (native.get("active", 0), stage)
            )
        finally:
            c.close()
    except (KeyError, TypeError, ValueError, OSError, http.client.HTTPException):
        return "暂时无法连接，请在主对话重新打开面板"


def report():
    print("Gemini 协作 · 本机检查", VERSION)
    flags = local(CLI, "features", "list") if CLI else None
    state = next(
        (
            l.split()[-1]
            for l in (flags or "").splitlines()
            if l.split()[:1] == ["enable_mcp_apps"]
        ),
        "",
    )
    print(
        "全局 MCP 实验渲染  ",
        {"true": "已启用", "false": "已关闭"}.get(state, "当前 CLI 未报告此项"),
    )
    target = HOME / ".codex/plugins/cache/orca-local/orca-duo" / VERSION
    script = HOME / ".codex/skills/gemini-collab/scripts/native.py"
    found = (
        (target / ".codex-plugin/plugin.json").is_file()
        and (target / ".mcp.json").is_file()
        and script.is_file()
    )
    print(
        "插件与 Skill 文件  ",
        "已安装" if found else "文件不完整或版本已变化，请在插件页核对",
    )
    print("本机协作服务       ", health())
    helper = HOME / "Library/Services/Orca Gemini Quote.service"
    valid_service = (
        helper.is_dir()
        and local("/usr/bin/codesign", "--verify", "--deep", "--strict", helper)
        is not None
    )
    print(
        "引用到 Gemini      ",
        (
            "Mac 服务文件完整，仅核对文件"
            if valid_service
            else "Mac 服务未就绪，可在主对话引用后说「给 Gemini」"
        ),
    )
    try:
        info = plistlib.loads((APP / "Contents/Info.plist").read_bytes())
        valid = (
            local("/usr/bin/codesign", "--verify", "--deep", "--strict", APP)
            is not None
        )
        print(
            "Orca Duo 桌面版    ",
            info["CFBundleShortVersionString"],
            "签名完整" if valid else "请检查签名",
        )
    except (OSError, KeyError, ValueError, plistlib.InvalidFileException):
        print("Orca Duo 桌面版     未找到。仍可从 Codex 进入。")
    version = local(AGY, "--version")
    print("Antigravity CLI    ", version[:60] if version else "暂不可用")
    print(
        "Colab CLI          ",
        "已安装" if (HOME / ".local/bin/colab").is_file() else "未找到",
    )
    if state == "true":
        print("\n若侧栏空白、其他插件异常或 Codex 不稳定，先保存工作。")
        print("可双击「关闭 Codex 实验渲染」，再重新打开 Codex 比较。")
    print("兼容入口可以在主对话说「用兼容页签打开本对话的 Gemini 面板」。")
    print("此检查不读取消息正文，不验证云端登录，不修改设置，不启动推理。")


if __name__ == "__main__":
    report()
