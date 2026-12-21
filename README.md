<div align="center">
<img src="ui/duo.svg" width="64" alt="">
<h1>Orca Duo</h1>
<strong>Get a second opinion from Gemini inside Codex.</strong>

Let Codex make the change, Gemini challenge it, and Codex run the test.

[中文介绍](README.zh-CN.md) · [Quick start](#quick-start) · [How it works](#how-it-works) · [Report a bug](https://github.com/haosenhuo2006/orca-duo/issues/new)

<img src="docs/images/quote.png" width="31%" alt="Quote a Codex reply in a Gemini draft">
<img src="docs/images/models.png" width="31%" alt="Pick the Gemini model and effort">
<img src="docs/images/progress.png" width="31%" alt="Follow the current step and Codex verification">

<sub>Example project · Chinese interface · Model availability depends on your account</sub>
</div>

## Try one review

> I changed the retry logic. Ask Gemini to find a sequence of timeouts that could submit the same order twice. Show me the prompt first. Then write a regression test and tell me whether it fails.

**You decide what Gemini sees.** Quote a paragraph, attach a diff, or choose a file. Preview the prompt and enable confirmation for Codex-initiated requests. Pick a model and reasoning effort for the project, or override them for a single question.

**Keep the verdict with the work.** The sidebar tracks the current step, Gemini’s reply and what Codex verified. Use a separate chat for a tangent, then hand a useful result back to Codex.

## Quick start

Tested on Apple Silicon. The optional Swift apps target macOS 13+. The plugin needs a signed-in Codex desktop client with local plugin support, Apple Command Line Tools, system Python 3.9+ and Antigravity CLI at `~/.local/bin/agy`. The UI is currently in Chinese.

```sh
git clone https://github.com/haosenhuo2006/orca-duo.git
cd orca-duo
~/.local/bin/agy login --status
/usr/bin/python3 -I install-plugin.py
/usr/bin/python3 -I gemini-collab/scripts/doctor.py
```

If the login check fails, run `~/.local/bin/agy login` first. The installer copies the skill into `~/.codex/skills/gemini-collab` and registers a local marketplace and plugin. It backs up existing matching directories. No global rendering flags are changed.

Reopen Codex, open a project, and ask **“Open Gemini collaboration for this thread”** or **「打开 Gemini 协作」**. Pick a model in the footer. Try the review prompt above with a sample diff.

Native rendering depends on the host build. If the sidebar is missing, ask **“Open the Gemini panel in a compatibility tab.”** The experimental `enable_mcp_apps` flag affects all MCP apps. The optional desktop window and selection helper can be built separately.

<details>
<summary>Build the optional macOS apps</summary>

```sh
./build.sh "$PWD/build"
bash selection-button/build.sh "$PWD/build"
```

Open the apps from `build/`. They use local ad hoc signing. The optional selection helper needs macOS Accessibility permission. Open the target sidebar first, then select text in Codex and click **在 Orca 协作中提问**. The selection goes into a local draft. Review it before sending.

<img src="docs/images/selection.png" width="454" alt="Light and dark previews of the optional selection overlay">

The third button is a separate AppKit overlay. The first two buttons in this preview are a reference rendering. [Helper guide](selection-button/README.md)

</details>

## How it works

- **Codex** owns the project, edits and verification. A local MCP server binds each panel to a project and thread.
- **Gemini** receives a text request through Antigravity CLI. The collaboration path checks the model and read-only agent profile before handing over the prompt.
- **Storage** uses local SQLite under `~/Library/Application Support/Orca Duo/`. Drafts, prompts, answers and shared preferences are stored in plaintext. Enabled memories and recent history can be included in a request. Review the preview before sharing sensitive material. Gemini requests may consume your Google quota.
- **Idle behavior** uses SQLite change checks and releases the query connection after about 45 seconds without state reads. With only native clients, the service can exit after 15 minutes without requests or pending work.

[Architecture and setup in Chinese](docs/guide.zh-CN.md) · [Contributing and offline tests](CONTRIBUTING.md)

## Credits

Independent project derived from [stablyai/orca](https://github.com/stablyai/orca/tree/42d8a81cfc901d6678f35c6b46e1ace500c3abe2). It reuses task graph logic, database structures and model icons. See the [upstream license](gemini-collab/scripts/ORCA-LICENSE), [Lucide license](ui/LUCIDE-LICENSE) and [bundled libraries](gemini-collab/scripts/side/web/vendor). Original contributions are [MIT licensed](LICENSE). Product names and marks belong to their respective owners. Unaffiliated with OpenAI, Google or the upstream Orca team.

If Orca Duo helped you catch a bug, a ⭐ helps others find it.
