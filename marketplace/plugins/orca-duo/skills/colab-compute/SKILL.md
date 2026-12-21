---
name: colab-compute
description: Check Colab status and compute preferences for training, GPU work and long experiments. 运行训练、批量推理、GPU/CUDA 计算、耗时的科研实验或查询 Google Colab 算力时使用。默认优先使用 Colab CLI，遵循项目算力选择。本地小测试可直接运行。
---

# 科研计算

先遵守用户当前要求和项目约定。只要求写代码、讲解或等确认时，不启动实验。Codex、Gemini 的服务端推理不迁移到 Colab。按本机 Google Colab CLI 的 colab skill 和相应子命令帮助执行，优先用已配置的终端登录。

1. 在当前项目目录运行 `/usr/bin/python3 -I "$HOME/.codex/skills/gemini-collab/scripts/compute.py"` 取得偏好。colab 表示训练、批量推理和高负载计算优先使用 Colab，local 表示本地优先，ask 表示在决定重任务的设备前询问用户。未设置的项目默认为 colab。本地适合小样本、语法、单测、形状检查、可视化、交互调试，或不能外传的数据。只有用户指定才用 --set colab、--set local 或 --set ask 改当前项目。
2. 云端运行前先做必要的小测试，用 `colab sessions` 与 `colab usage` 确认已有会话和配额，断线后先查作业、日志和已保存的结果。选满足需求的设备，普通 GPU 实验可从 T4 开始。超出用户资源授权、可能产生额外付费或需要发送未授权的私有材料时先明确范围。不要买算力、改订阅、传凭证、同步完整目录或自动挂载 Drive。
3. 一次性脚本使用 `colab run --gpu T4 -s 任务唯一名 实验.py`，只传检查过的必要脚本。它会自动释放实例，标准输出保存到项目结果文件。需要取回多文件结果、模型权重或续训时，先 `colab new -s 任务唯一名 --gpu T4`，按需用 upload、exec -s 任务唯一名 -f 脚本.py、download。定期保存可恢复检查点。先核对下载结果，再用 `colab stop -s 任务唯一名` 释放自己创建的临时实例，最后核对 sessions。不要停止用户已有的任务。用户明确要求保留时除外。
4. 云端不可用时，如果本地可兼容、时间与内存合理且用户允许，切回本地并说明原因。需要 CUDA 时先检查兼容性，不把小样本测试当完整结果。交付说明实际设备、执行范围、结果文件及是否释放了资源。
