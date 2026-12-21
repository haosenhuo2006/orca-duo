<div align="center">
<h1><img src="ui/duo.svg" width="30" alt=""> Orca Duo</h1>

**A Gemini sidebar for Codex on macOS.** Quote a line, get a second opinion and test it in the same thread.

[简体中文](README.zh-CN.md) · [Quick start](#quick-start) · [How it works](#how-it-works)

<a href="https://github.com/haosenhuo2006/orca-duo/releases/download/v3.7.0/orca-duo-30s.mp4">
<picture>
  <source media="(max-width: 640px) and (prefers-reduced-motion: reduce)" srcset="docs/demo/portrait.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo/poster.png">
  <source media="(max-width: 640px)" type="image/webp" srcset="docs/demo/portrait.webp">
  <img width="100%" alt="In 30 seconds, quote a checkout retry, choose a Gemini model and hand a duplicate order risk back to Codex for a regression test." src="docs/demo/orca-duo.gif">
</picture>
</a>

**[Download the 30s demo · 1080p MP4](https://github.com/haosenhuo2006/orca-duo/releases/download/v3.7.0/orca-duo-30s.mp4)** · [Transcript](docs/demo/README.md) · [Run the example](tests/checkout.cjs)

<sub>Real Orca Duo panel · Example project and scripted replies · English and 简体中文</sub>
</div>

## Try one review

> Can this retry place two orders? Show me the prompt before asking Gemini. Then reproduce the failure and test the fix.

In the demo, the server saves an order but the gateway times out. Retrying creates a second order. Run `node tests/checkout.cjs` to see what happens when the server recognizes the same checkout key on both attempts. The example runs offline.

**You decide what Gemini sees.** Quote a paragraph, attach a diff, or choose a file. Preview the prompt and enable confirmation for Codex-initiated requests. Pick a model and reasoning effort for the project, or override them for a single question.

**Keep the verdict with the work.** The sidebar tracks the current step, Gemini’s reply and what Codex verified. Use a separate chat for a tangent, then hand a useful result back to Codex.

## Quick start

Tested on Apple Silicon. The optional Swift apps target macOS 13+. The plugin needs a signed-in Codex desktop client with local plugin support, Apple Command Line Tools, system Python 3.9+ and Antigravity CLI at `~/.local/bin/agy`.

```sh
git clone https://github.com/haosenhuo2006/orca-duo.git
cd orca-duo
~/.local/bin/agy login --status
/usr/bin/python3 -I install-plugin.py
/usr/bin/python3 -I gemini-collab/scripts/doctor.py
```

If the login check fails, run `~/.local/bin/agy login` first. The installer copies the skill into `~/.codex/skills/gemini-collab` and registers a local marketplace and plugin. It backs up existing matching directories. No global rendering flags are changed.

Reopen Codex, open a project, and ask **“Open Gemini collaboration for this thread”** or **「打开 Gemini 协作」**. Pick a model in the footer. Try the review prompt above with a sample diff.

**Language**　The panel follows Codex or your browser. Choose **… → Language → English** (中文界面 **… → 语言 → English**) to override it for this project. Messages, drafts, quotes and memories keep their original wording. The installer uses the Mac’s language for plugin labels. Use `install-plugin.py --language en` on the install line above to pin those labels to English.

Native rendering depends on the host build. If the sidebar is missing, ask **“Open the Gemini panel in a compatibility tab.”** The experimental `enable_mcp_apps` flag affects all MCP apps. The optional desktop window and selection helper can be built separately.

<details>
<summary>Build the optional macOS apps</summary>

```sh
build_dir="$(mktemp -d)"
./build.sh "$build_dir"
bash selection-button/build.sh "$build_dir"
open "$build_dir"
```

Move the apps you want to Applications. They use local ad hoc signing. The optional selection helper needs macOS Accessibility permission and follows your Mac’s language. Open the target sidebar first, then select text in Codex and click **Ask in Orca**. The selection goes into a local draft. Review it before sending.

<img src="docs/images/selection-en.png" width="454" alt="Ask in Orca next to the selection menu in light and dark mode">

The third button is a separate AppKit overlay. The first two buttons in this preview are a reference rendering. [Helper guide](selection-button/README.md)

</details>

## How it works

- **Codex** owns the project, edits and verification. A local MCP server binds each panel to a project and thread.
- **Gemini** receives a text request through Antigravity CLI. The collaboration path checks the model and read-only agent profile before handing over the prompt.
- **Storage** uses local SQLite under `~/Library/Application Support/Orca Duo/`. Drafts, prompts, answers and shared preferences are stored in plaintext. Enabled memories and recent history can be included in a request. Review the preview before sharing sensitive material. Gemini requests may consume your Google quota.
- **Idle behavior** uses SQLite change checks and releases the query connection after about 45 seconds without state reads. With only native clients, the service can exit after 15 minutes without requests or pending work.

[Architecture and setup in Chinese](docs/guide.zh-CN.md) · [Contributing and offline tests](CONTRIBUTING.md) · [Report a bug](https://github.com/haosenhuo2006/orca-duo/issues/new)

## Credits

Independent project derived from [stablyai/orca](https://github.com/stablyai/orca/tree/42d8a81cfc901d6678f35c6b46e1ace500c3abe2). It reuses task graph logic, database structures and model icons. See the [upstream license](gemini-collab/scripts/ORCA-LICENSE), [Lucide license](ui/LUCIDE-LICENSE) and [bundled libraries](gemini-collab/scripts/side/web/vendor). Original contributions are [MIT licensed](LICENSE). Product names and marks belong to their respective owners. Unaffiliated with OpenAI, Google or the upstream Orca team.

If Orca Duo helped you catch a bug, a ⭐ helps others find it.
