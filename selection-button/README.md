# Orca 选中提问 1.2 · Ask in Orca

Select a passage in a Codex reply and choose **Ask in Orca**. With one active Gemini panel, the quote goes into that thread’s local draft. Check it before sending. The helper follows the macOS language, independently of the panel setting. See the [build instructions](../README.md#quick-start).

在 Codex 主对话选中文字，点第三项「在 Orca 协作中提问」，即可把选区放进本机的 Gemini 草稿。你可以继续加引用、写问题或移除引用。只有你点发送才会提交。

第三项由独立的 macOS 小工具绘制。它沿用原菜单的高度，按两个按钮的宽度和行高估算字号。默认把两侧间距收为一条分隔线，沿用整排按钮的外轮廓。公开的 [OpenAI MCP 扩展规范](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#mcp-app-entrypoints) 目前列出全局、会话、深链接和文件入口，未提供选区菜单插槽。

## 使用

1. 打开「Orca 选中提问」。首次运行在「系统设置 → 隐私与安全性 → 辅助功能」中允许这个应用。列表中没有时用「＋」手动添加。登录后如果尚未运行，打开一次即可。
2. 在 Codex 的目标对话展开「Gemini 协作」侧栏。保持只有这个目标在线。先回到主任务，避免在「单独聊」里找不到主任务的草稿。
3. 拖选最近的主对话消息、正式回复或进度说明里的文字，点「在 Orca 协作中提问」。看到「已加入草稿」后，到侧栏输入问题。「草稿中已有引用」表示该段已在当前草稿里，不会重复添加。
4. 菜单栏的引号气泡可暂停、切换外观或退出。默认勾选「贴合原菜单」。若 Codex 更新后布局变了，可取消勾选，恢复留有间距的独立按钮。如果 Codex 使用单独的主题，可在「外观」选浅色或深色。默认跟随系统。没有登录项或自动启动任务。

## 它怎样工作

- 仅在前台应用的标识和签名符合 Codex 时接入。使用 macOS 辅助功能通知和前台鼠标操作识别选区菜单。优先使用已有的无障碍树，或请求启用 [Electron 的辅助功能接口](https://www.electronjs.org/docs/latest/tutorial/accessibility)。部分版本只支持进程属性 `AXEnhancedUserInterface`，该兼容方式可能随版本变化。只尝试打开读到为关的进程属性，切出、暂停和正常退出时只请求恢复由本工具打开的属性。不会修改官方安装包，不读全局剪贴板，不录屏，不监听键盘。
- 检测时检查按钮的标识、大小、位置和选区边界。能识别中文或英文按钮时才显示。优先放在右侧，空间不足时改放左边。两侧都放不下时改用独立的上方或下方按钮。接缝处覆盖原圆角的装饰层允许点击穿透，按钮本身的点击区止于原菜单边缘。缩放、主题和字体渲染可能造成细微差异。
- 仅点击新按钮后读取选中的原文，经标准输入交给已安装的 `~/.codex/skills/gemini-collab/scripts/panel.py selection`。本机服务先确认只有一个可用的目标面板，再按项目与对话核对选区。性能更新版最多读取近 48 轮消息摘要，并可按需查找近 10 轮已记录的可见进度说明。核对时兼容换行和常见 Markdown 样式，放进草稿的仍是选中的原文。系统消息、内部事件与工具输出不作为证明。
- 草稿由 Orca Duo 管理。小工具不额外保存文字。仅在 `~/Library/Caches/local.orca.duo.selection/status.json` 覆盖保存进程、授权、是否显示过按钮和最后一次操作结果等状态，不写正文、窗口标题和坐标。正常退出时移除该状态文件。
- [macOS 辅助功能权限](https://support.apple.com/zh-cn/guide/mac-help/mh43185/mac) 的系统授权范围比本工具实际使用的范围大。随时可以在系统设置中撤销。卸载时先在菜单栏退出，再关掉该权限并移走「Orca 选中提问.app」。原 Orca Duo 侧栏、项目资料和草稿都不依赖它。

## 故障排查

**看到「未匹配，请拖入」**　表示按钮读到了选区，但未能在目标对话的可见记录中确认它。旧版只核对简短的正式消息，进度说明和长回复后半段容易被遗漏。请确认协作服务已更新。很早的回复、尚未记录的文字、复杂公式或跨多条消息的选区仍可能无法核实。可选单条消息中的一段重试，或把原文拖进目标侧栏并在发送前核对。只看到这条提示时不必重设辅助功能权限。

升级后若菜单栏显示「等待辅助功能授权」，请在「系统设置 → 隐私与安全性 → 辅助功能」里重新开启「Orca 选中提问」。若开关原本就开着，先关再开。仍然不生效时，移除该条目并重新添加 `~/Applications/Orca 选中提问.app`。系统授权由你操作。无需修改 Codex 的全局实验开关。

按钮没出现时，回到 Codex 主对话，用鼠标拖选一段普通文本，先确认两个内置选项也出现。按钮只在菜单仍可识别且有可用显示空间时出现。只有一张内嵌卡片时，先点卡片上的「在对话侧栏展开」。多个对话有 Gemini 面板时可直接把原文拖进目标面板。也可随时使用「添加到对话」，在主对话里发送「给 Gemini」。

## 从源码构建

需要 Apple Silicon、macOS 13 或更高版本和 Xcode 命令行工具。使用选区按钮时请安装配套的 Orca Duo 3.7 本机服务。构建和测试可直接使用仓库源码。按钮语言跟随 macOS，面板可按项目单独选择。进入此目录运行如下命令。目标文件夹应为新目录，避免覆盖已有副本。

```sh
/bin/bash build.sh "$PWD/build"
/usr/bin/python3 -I Tests/check.py "$PWD/test-output/zh" zh-Hans
/usr/bin/python3 -I Tests/check.py "$PWD/test-output/en" en
```

构建使用本机临时签名，未经过 Apple 公证。更新二进制后系统可能要求重新授权。测试在临时目录启动本机回环服务和独立数据库，使用构造的对话，校验桌面控件、签名筛选、原文核对和重复点击。预览中的前两个按钮为示意，第三个取自程序的实际控件。
