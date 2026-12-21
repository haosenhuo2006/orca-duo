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

Keep changes focused. Include a regression test for behavior changes and a screenshot with synthetic data for visible UI changes. Preserve the project and thread checks when changing how context moves between agents.
