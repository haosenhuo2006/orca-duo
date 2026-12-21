# Orca Duo · 在 Codex 里和 Gemini 协作

[English](README.md) · [完整指南](docs/guide.zh-CN.md) · [选区按钮](selection-button/README.md)

**Codex 负责改代码，Gemini 提出质疑，最后由 Codex 跑测试验证。** 整个过程都能在当前项目里看到。

<a href="https://github.com/haosenhuo2006/orca-duo/releases/download/v3.7.0/orca-duo-30s.mp4">
<picture>
  <source media="(max-width: 640px) and (prefers-reduced-motion: reduce)" srcset="docs/demo/portrait.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo/poster.png">
  <source media="(max-width: 640px)" type="image/webp" srcset="docs/demo/portrait.webp">
  <img width="100%" alt="30 秒看完一次协作，选中重试代码，选择 Gemini 型号，最后交给 Codex 验证重复下单风险。" src="docs/demo/orca-duo.gif">
</picture>
</a>

[下载 30 秒演示 · 1080p MP4](https://github.com/haosenhuo2006/orca-duo/releases/download/v3.7.0/orca-duo-30s.mp4) · [中文解说](docs/demo/README.md#中文解说) · [运行示例](tests/checkout.cjs)

*演示使用真实 Orca Duo 面板、示例项目和预设对话。可用型号以你的账号为准。*

<details>
<summary>查看中文界面</summary>

<img src="docs/images/quote.png" width="31%" alt="引用主对话">
<img src="docs/images/models.png" width="31%" alt="手动选择型号和推理强度">
<img src="docs/images/progress.png" width="31%" alt="当前步骤与核验结果">

</details>

## 第一次试什么

> 我改了请求重试逻辑。请 Gemini 找一个可能导致重复下单的超时场景。先让我看发送预览，再由你写回归测试，告诉我能不能复现。

在仓库根目录运行 `node tests/checkout.cjs` 即可离线复现片中的例子。服务器已保存订单，但网关返回超时。两次请求共用一个结账标识，服务端据此去重，最终只产生一笔订单。

- **选中一句话就能追问。** 安装可选的选区助手后，先展开目标侧栏，再选中文字，点「在 Orca 协作中提问」。选区先进入草稿。
- **每次发什么，由你决定。** 可以添加文件、Git 差异或选中的原文，预览完整问题，手动调整型号和推理强度，也可以开启逐条确认。
- **让讨论跟着进度走。** 主任务保留当前步骤、验收条件和核验结果。临时问题放进「单独聊」，有价值的结论再交给 Codex。

## 安装

已在 Apple Silicon 上测试，可选桌面组件要求 macOS 13 及以上。准备好支持本地插件的 Codex 桌面端、Apple 命令行工具、系统 Python 3.9+ 和 Antigravity CLI。未登录时先运行 `~/.local/bin/agy login`。

```sh
git clone https://github.com/haosenhuo2006/orca-duo.git
cd orca-duo
~/.local/bin/agy login --status
/usr/bin/python3 -I install-plugin.py
/usr/bin/python3 -I gemini-collab/scripts/doctor.py
```

安装器会备份已有的同名目录，将技能复制到 `~/.codex/skills/gemini-collab` 并注册本地插件。保存工作，重开 Codex，在项目里说 **「打开 Gemini 协作」**。原生显示取决于客户端支持情况。遇到空白侧栏可以说「用兼容页签打开 Gemini 协作」。安装器不会更改全局实验开关。

**切换语言**　面板默认跟随 Codex 或浏览器。在右上角选「… → 语言 → English」，或从英文界面选「… → Language → 简体中文」。语言按项目保存，消息、草稿、引用和记忆保留原文。插件入口名称跟随安装时的 macOS 语言，也可在安装命令末尾加 `--language zh-CN` 或 `--language en`。

桌面窗口和选区按钮可[单独构建](README.md#quick-start)。选区按钮由独立应用绘制，跟随 macOS 语言，需要你手动授予辅助功能权限。

**隐私与费用**　记录以明文存放在 `~/Library/Application Support/Orca Duo/`。发送时可能包含已启用的偏好、项目记忆和近期协作记录。发送前可检查预览。调用 Gemini 可能消耗 Google 账号额度。

本项目基于 [stablyai/orca](https://github.com/stablyai/orca) 开发，保留[上游许可](gemini-collab/scripts/ORCA-LICENSE)。原创部分采用 [MIT](LICENSE)。独立维护，与 OpenAI、Google 和上游团队没有官方关联。
