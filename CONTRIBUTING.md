# Contributing

For a bug report include your macOS version, Codex build, Antigravity CLI version, panel mode, a minimal reproduction with dummy text, and what you expected. Redact private paths. Keep tokens, connection files, chat logs and SQLite databases out of issues and pull requests.

Run the local checks from the repository root with Apple Command Line Tools installed.

```sh
/usr/bin/python3 -I test_collab.py
/usr/bin/python3 -I tests/budget.py
/usr/bin/python3 -I tests/performance.py
/usr/bin/python3 -I tests/reconnect.py
```

These tests use temporary data and simulated responses. The last check needs loopback access. See the [testing guide](docs/guide.zh-CN.md#回归测试) for Playwright and plugin protocol tests.

The checkout example needs only Node.js. The panel tests also need Playwright, a Chromium browser and loopback access. Set `ORCA_CHROME` to your browser executable if needed. Add `ORCA_TEST_SERVER=actual` or `ORCA_TEST_SERVER=modern` to either panel test to exercise the Codex CLI in a temporary home.

```sh
node tests/checkout.cjs
node tests/tasks.cjs
node tests/ui.cjs
ORCA_TEST_ENGLISH=1 node tests/ui.cjs
```

Translate interface labels and prompt headings only. Leave messages, quoted passages, filenames and memories intact. Check both languages with synthetic data, including tooltips and keyboard labels.

Keep changes focused. Include a regression test for behavior changes and a screenshot with synthetic data for visible UI changes. Preserve the project and thread checks when changing how context moves between agents.
