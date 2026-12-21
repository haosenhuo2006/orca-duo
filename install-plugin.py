#!/usr/bin/python3
"""Install the local Codex plugin and its shared companion Skill using the official CLI."""
from pathlib import Path
import subprocess, os, json, shutil, sys, tempfile, argparse

os.umask(0o077)
SRC = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SRC / "gemini-collab/scripts"))
from side.language import system_language

parser = argparse.ArgumentParser(
    description="Install the local Orca Duo plugin for Codex."
)
parser.add_argument("--test", type=Path, help="Install in an isolated test home")
parser.add_argument(
    "--language",
    choices=["en", "zh-CN"],
    help="Codex plugin labels (default: macOS language)",
)
args = parser.parse_args()
TEST = args.test is not None
LANGUAGE = args.language or system_language()


def label(zh, en):
    return en if LANGUAGE == "en" else zh


ROOT = (
    args.test.resolve()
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


def english_metadata():
    # Codex indexes these static labels when the local marketplace is installed.
    def read(path):
        return json.loads(path.read_text(encoding="utf-8"))

    def save(path, obj):
        path.write_text(
            json.dumps(obj, indent=2, ensure_ascii=False) + "\n", encoding="utf-8"
        )

    catalog = MARKET / ".agents/plugins/marketplace.json"
    metadata = read(catalog)
    metadata["interface"]["displayName"] = "Orca Duo · Local"
    save(catalog, metadata)
    plugin = MARKET / "plugins/orca-duo"
    manifest = plugin / ".codex-plugin/plugin.json"
    data = read(manifest)
    data["description"] = (
        "Quote a passage from Codex, ask Gemini for a second opinion and verify the result in the same thread."
    )
    data["interface"].update(
        displayName="Gemini for Codex",
        shortDescription="Ask Gemini to review your work inside Codex",
        longDescription="Open a Gemini panel for the active project. Quote a passage into a local draft, choose a model and reasoning effort, and preview the request. Keep a separate side chat or bring a reply back to Codex for verification. Manage shared memory and Colab preferences.",
        defaultPrompt=[
            "Open the Gemini panel for this thread.",
            "Check progress on the current step.",
            "Ask Gemini to draft a note, then check the facts and keep my voice.",
            "Ask Gemini to review the plan, then verify the findings in Codex.",
            "Check this project’s Colab preference and session status.",
        ],
    )
    save(manifest, data)
    for folder, name, summary, prompt in [
        (
            SKILL,
            "Gemini for Codex",
            "Draft, edit, explain or review with Gemini in the current Codex thread",
            "Use $gemini-collab to open this thread’s Gemini panel.",
        ),
        (
            plugin / "skills/gemini",
            "Gemini",
            "Choose a model, ask for a review and verify findings with Codex",
            "Use $gemini to open the Gemini panel for this thread.",
        ),
        (
            plugin / "skills/colab-compute",
            "Colab compute",
            "Prefer Colab for long experiments and local compute for small checks",
            "Use $colab-compute to check this project’s compute preference and Colab status.",
        ),
    ]:
        path = folder / "agents/openai.yaml"
        fields = dict(
            display_name=name, short_description=summary, default_prompt=prompt
        )
        lines = path.read_text(encoding="utf-8").splitlines()
        for i, line in enumerate(lines):
            key = line.strip().partition(":")[0]
            if line.startswith("  ") and key in fields:
                lines[i] = (
                    "  " + key + ": " + json.dumps(fields[key], ensure_ascii=False)
                )
        path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def install():
    ROOT.mkdir(mode=0o700, parents=True, exist_ok=True)
    CH.mkdir(mode=0o700, parents=True, exist_ok=True)
    if SKILL.is_symlink() or MARKET.is_symlink():
        sys.exit(
            label(
                "请先检查同名符号链接，未覆盖。",
                "Check the existing symlink. Nothing was overwritten.",
            )
        )
    if SKILL.exists() and not (SKILL / "scripts/duo.py").is_file():
        sys.exit(
            label(
                "同名 Skill 来源不同，未覆盖。",
                "A different skill uses this name. Nothing was overwritten.",
            )
        )
    if (
        MARKET.exists()
        and not (MARKET / "plugins/orca-duo/.codex-plugin/plugin.json").is_file()
    ):
        sys.exit(
            label(
                "同名本地插件目录来源不同，未覆盖。",
                "A different plugin directory uses this name. Nothing was overwritten.",
            )
        )
    if not TEST and (SKILL.exists() or MARKET.exists()):
        backup = Path(tempfile.mkdtemp(prefix="before-plugin-", dir=ROOT))
        for installed in (SKILL, MARKET):
            if installed.exists():
                copy(installed, backup / installed.name)
    copy(SRC / "gemini-collab", SKILL)
    copy(SRC / "marketplace", MARKET)
    if LANGUAGE == "en":
        english_metadata()
    server = {
        "env": {"ORCA_LANGUAGE": LANGUAGE},
        "command": "/usr/bin/python3",
        "args": ["-I", str(SKILL / "scripts/native.py")],
    }
    if TEST:
        server["env"]["DUO_DATA"] = str(ROOT / "data")
    manifest = MARKET / "plugins/orca-duo/.mcp.json"
    manifest.write_text(
        json.dumps({"mcpServers": {"orca": server}}, ensure_ascii=False, indent=2)
        + "\n"
    )
    m = cli("marketplace", "add", str(MARKET))
    if m.get("marketplaceName") != "orca-local":
        sys.exit(
            label("插件目录注册未完成。", "The marketplace could not be registered.")
        )
    r = cli("add", "orca-duo@orca-local")
    if (
        r.get("pluginId") != "orca-duo@orca-local"
        or not (Path(r["installedPath"]) / ".mcp.json").exists()
    ):
        sys.exit(
            label("请在 Codex 中检查本地插件。", "Check the local plugin in Codex.")
        )
    print(
        label(
            "已安装 Gemini 协作 · Orca Duo ", "Installed Gemini for Codex · Orca Duo "
        )
        + r["version"]
    )


if __name__ == "__main__":
    install()
