#!/usr/bin/python3
"""Install the local Codex plugin and its shared companion Skill using the official CLI."""
from pathlib import Path
import subprocess, os, json, shutil, sys, tempfile

os.umask(0o077)
SRC = Path(__file__).resolve().parent
TEST = len(sys.argv) == 3 and sys.argv[1] == "--test"
if len(sys.argv) > 1 and not TEST:
    sys.exit("Usage: install-plugin.py [--test LOCAL-DIRECTORY]")
ROOT = (
    Path(sys.argv[2]).resolve()
    if TEST
    else Path.home() / "Library/Application Support/Orca Duo"
)
CH = ROOT / "home" if TEST else Path.home() / ".codex"
SKILL = CH / "skills/gemini-collab"
MARKET = ROOT / "local-plugin"
cmd = (
    shutil.which("codex")
    or "/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"
)
env = dict(os.environ, CODEX_HOME=str(CH))


def cli(*args):
    return json.loads(
        subprocess.check_output(
            [cmd, "plugin", *args, "--json"], env=env, text=True, timeout=35
        )
    )


def copy(src, dest):
    shutil.copytree(
        src,
        dest,
        dirs_exist_ok=True,
        ignore=shutil.ignore_patterns(".DS_Store", "__pycache__", "*.pyc", "._*"),
    )


def install():
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    CH.mkdir(mode=0o700, parents=True, exist_ok=True)
    if SKILL.is_symlink() or MARKET.is_symlink():
        sys.exit("请先检查同名符号链接，未覆盖。")
    if SKILL.exists() and not (SKILL / "scripts/duo.py").is_file():
        sys.exit("同名 Skill 来源不同，未覆盖。")
    if (
        MARKET.exists()
        and not (MARKET / "plugins/orca-duo/.codex-plugin/plugin.json").is_file()
    ):
        sys.exit("同名本地插件目录来源不同，未覆盖。")
    if not TEST and (SKILL.exists() or MARKET.exists()):
        backup = Path(tempfile.mkdtemp(prefix="before-plugin-", dir=ROOT))
        for installed in (SKILL, MARKET):
            if installed.exists():
                copy(installed, backup / installed.name)
    copy(SRC / "gemini-collab", SKILL)
    copy(SRC / "marketplace", MARKET)
    server = {
        "command": "/usr/bin/python3",
        "args": ["-I", str(SKILL / "scripts/native.py")],
    }
    if TEST:
        server["env"] = {"DUO_DATA": str(ROOT / "data")}
    manifest = MARKET / "plugins/orca-duo/.mcp.json"
    manifest.write_text(
        json.dumps({"mcpServers": {"orca": server}}, ensure_ascii=False, indent=2)
        + "\n"
    )
    m = cli("marketplace", "add", str(MARKET))
    if m.get("marketplaceName") != "orca-local":
        sys.exit("插件目录注册未完成。")
    r = cli("add", "orca-duo@orca-local")
    if (
        r.get("pluginId") != "orca-duo@orca-local"
        or not (Path(r["installedPath"]) / ".mcp.json").exists()
    ):
        sys.exit("请在 Codex 中检查本地插件。")
    print("已安装 Gemini 协作 · Orca Duo " + r["version"])


if __name__ == "__main__":
    install()
