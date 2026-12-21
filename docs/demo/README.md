# Two attempts. One order.

[1080p MP4 · 30 seconds](https://github.com/haosenhuo2006/orca-duo/releases/download/v3.7.0/orca-duo-30s.mp4) · [中文解说](#中文解说) · [Quick start](../../README.md#quick-start)

The left side explains the example. The right side shows Orca Duo’s English panel running in a test host. The Codex selection and compose areas are illustrations. The prompts, model list and replies use sample data. The video has quiet interface sounds and no narration.

| Time | What happens |
| --- | --- |
| 00:00 | Gemini reviews a checkout retry. Codex checks the result. |
| 00:03 | Select `await retry(() => postOrder(cart))` and click **Ask in Orca**. The quote appears in a local draft. |
| 00:07 | Ask “Review this retry. Could it place two orders?” Choose a model and set reasoning effort to High. Send the question. |
| 00:13 | Gemini points out that a gateway can return a 504 after the order was saved. A retry can create a second order. |
| 00:18 | **Hand off to Codex** puts a short verification request in the original thread. Review it and confirm before sending. |
| 00:23 | The test reproduces two orders. With one idempotency key per checkout and server-side deduplication, both attempts return the same order. |

Run `node tests/checkout.cjs` from the repository root. The [offline test](../../tests/checkout.cjs) uses an in-memory order list and checks both outcomes. No Google account or payment service is needed.

## 中文解说

右侧录制的是测试宿主中的 Orca Duo 英文面板，左侧展示操作过程。主对话选区与输入框为示意，项目、型号列表和对话使用演示数据。视频只有轻提示音，无旁白。

| 时间 | 操作与结果 |
| --- | --- |
| 00:00 | Gemini 复核重试逻辑，Codex 验证结果。 |
| 00:03 | 选中下单代码，点「在 Orca 协作中提问」，原文进入本机草稿。 |
| 00:07 | 问「重试会不会导致重复下单」，选择型号与推理强度后发送。 |
| 00:13 | Gemini 指出，订单可能已经保存，网关却返回了 504 超时。此时重试会有重复下单的风险。 |
| 00:18 | 点「交给 Codex」，回到原对话确认简短的核验请求。 |
| 00:23 | 测试先复现两笔订单。为同一次结账复用幂等键，服务端按键去重，两次请求最终只产生一笔订单。 |

在仓库根目录运行 `node tests/checkout.cjs` 即可[离线复现](../../tests/checkout.cjs)。测试只使用内存中的示例数据。
