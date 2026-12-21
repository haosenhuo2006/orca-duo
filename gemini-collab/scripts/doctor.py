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
sys.path.insert(0, str(Path(__file__).resolve().parent))
from side.language import system_language

ENGLISH = system_language() == "en"


def label(zh, en):
    return en if ENGLISH else zh


HOME = Path.home()
WORK = HOME / "Library/Application Support/Orca Duo"
APP = HOME / "Applications/Orca Duo.app"
BUNDLED = Path(
    "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
)
CLI = BUNDLED if BUNDLED.is_file() else shutil.which("codex")
AGY = HOME / ".local/bin/agy"
VERSION = "3.7.0"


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
        return label(
            "待启动，下次打开面板时自动连接", "Idle. Open the panel to connect."
        )
    try:
        if file.is_symlink() or file.stat().st_mode & 0o077:
            return label(
                "本地连接配置权限异常，已跳过连接",
                "Unexpected connection file permissions. Skipped.",
            )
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
                return label(
                    "版本未同步，请先保存工作再重新打开",
                    "Version mismatch. Save your work and reopen.",
                )
            native = result.get("native", {})
            stage = next(
                (
                    label
                    for key, label in [
                        (
                            "interactive",
                            label("收到过面板操作", "Panel interaction confirmed"),
                        ),
                        (
                            "rendered",
                            label("收到过可见界面回执", "Panel visibility confirmed"),
                        ),
                        (
                            "connected",
                            label(
                                "已连接，未确认显示",
                                "Connected, visibility unconfirmed",
                            ),
                        ),
                        (
                            "bound",
                            label(
                                "工具已调用，尚未连接界面",
                                "Tool called, awaiting UI connection",
                            ),
                        ),
                    ]
                    if native.get(key)
                ),
                label("未收到原生调用", "No native calls"),
            )
            return label(
                "在线\n原生界面（本机）   正在显示 %d 个 · %s\n                  仅统计本次服务启动后近 24 小时的连接",
                "Online\nNative panels       %d visible · %s\n                    Local connections since startup, up to 24 hours",
            ) % (native.get("active", 0), stage)
        finally:
            c.close()
    except (KeyError, TypeError, ValueError, OSError, http.client.HTTPException):
        return label(
            "暂时无法连接，请在主对话重新打开面板",
            "Unavailable. Reopen the panel from the main thread.",
        )


def report():
    print(label("Gemini 协作 · 本机检查", "Orca Duo · Local checks"), VERSION)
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
        label("全局 MCP 实验渲染  ", "MCP app rendering  "),
        {"true": label("已启用", "Enabled"), "false": label("已关闭", "Disabled")}.get(
            state, label("当前 CLI 未报告此项", "Unknown to this CLI")
        ),
    )
    target = HOME / ".codex/plugins/cache/orca-local/orca-duo" / VERSION
    script = HOME / ".codex/skills/gemini-collab/scripts/native.py"
    found = (
        (target / ".codex-plugin/plugin.json").is_file()
        and (target / ".mcp.json").is_file()
        and script.is_file()
    )
    print(
        label("插件与 Skill 文件  ", "Plugin and skill   "),
        (
            label("已安装", "Installed")
            if found
            else label(
                "文件不完整或版本已变化，请在插件页核对",
                "Check plugin files and version",
            )
        ),
    )
    print(label("本机协作服务       ", "Local service      "), health())
    helper = HOME / "Library/Services/Orca Gemini Quote.service"
    valid_service = (
        helper.is_dir()
        and local("/usr/bin/codesign", "--verify", "--deep", "--strict", helper)
        is not None
    )
    print(
        label("引用到 Gemini      ", "Quote in Gemini    "),
        (
            label("Mac 服务文件完整，仅核对文件", "Service files verified")
            if valid_service
            else label(
                "Mac 服务未就绪，可在主对话引用后说「给 Gemini」",
                "Service unavailable. Select text in Codex and say “Give this to Gemini”.",
            )
        ),
    )
    try:
        info = plistlib.loads((APP / "Contents/Info.plist").read_bytes())
        valid = (
            local("/usr/bin/codesign", "--verify", "--deep", "--strict", APP)
            is not None
        )
        print(
            label("Orca Duo 桌面版    ", "Orca Duo desktop   "),
            info["CFBundleShortVersionString"],
            (
                label("签名完整", "Signature verified")
                if valid
                else label("请检查签名", "Check the signature")
            ),
        )
    except (OSError, KeyError, ValueError, plistlib.InvalidFileException):
        print(
            label(
                "Orca Duo 桌面版     未找到。仍可从 Codex 进入。",
                "Orca Duo desktop    Missing. You can still use the Codex panel.",
            )
        )
    version = local(AGY, "--version")
    print(
        "Antigravity CLI    ",
        version[:60] if version else label("暂不可用", "Unavailable"),
    )
    print(
        "Colab CLI          ",
        (
            label("已安装", "Installed")
            if (HOME / ".local/bin/colab").is_file()
            else label("未找到", "Not found")
        ),
    )
    if state == "true":
        print(
            label(
                "\n若侧栏空白、其他插件异常或 Codex 不稳定，先保存工作。",
                "\nSave your work if a panel goes blank or Codex becomes unstable.",
            )
        )
        print(
            label(
                "可双击「关闭 Codex 实验渲染」，再重新打开 Codex 比较。",
                "Try disabling enable_mcp_apps and reopening Codex. The flag affects all MCP apps.",
            )
        )
    print(
        label(
            "兼容入口可以在主对话说「用兼容页签打开本对话的 Gemini 面板」。",
            "For compatibility, ask Codex to open the Gemini panel in a compatibility tab.",
        )
    )
    print(
        label(
            "此检查不读取消息正文，不验证云端登录，不修改设置，不启动推理。",
            "This check leaves messages and settings alone. It does not verify cloud sign-in or run inference.",
        )
    )


if __name__ == "__main__":
    report()
