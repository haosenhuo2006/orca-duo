# Gemini 协作 · Orca Duo 3.7

[30 秒演示与中文解说](demo/README.md#中文解说) · [English quick start](../README.md#quick-start)

面板默认跟随 Codex 或浏览器的界面语言。点右上角「… → 语言」可为当前项目选择「跟随系统」「简体中文」或「English」。在英文界面使用 **… → Language**。同项目的其他面板会同步这个设置，不改已有消息、引用、记忆或草稿。静态插件入口按安装时的系统语言生成，安装命令可附加 `--language en` 或 `--language zh-CN`。独立的 macOS 选区按钮跟随系统语言。

平常就在 **Codex 主对话** 里说「对齐项目进度，继续这一步」。第一次协作可以说「这一步先核对损失归一化，固定同一批样本，让 Gemini 找反例，你来实测」。需要看面板时说「打开 Gemini 协作」。只对齐或打开面板不会向 Gemini 发问。

## 三处怎样接续

| 位置 | 这里管什么 | 你可以怎么做 |
|---|---|---|
| 项目 | 同一项目下各条对话都可查看本机目标和最近一次明确同步的里程碑 | 在右栏点顶部步骤 → 项目目标与里程碑。完成一步时，勾选「同时更新本项目的里程碑」才把结果给其他对话看 |
| Codex 主对话 | 确定当前一步、怎么验收、有哪些证据。负责读项目、实际改动和验证 | 说「对齐进度，继续这一步」。Codex 按协作技能读取和维护本机步骤。下一次接续会重新核对项目实况 |
| Gemini 协作 | 围绕当前问题讨论。保留提问、回复和 Codex 的核验结论 | 点顶部步骤看进展，点「只看本步」收起旧记录。想让 Codex 处理某条回复，点「交给 Codex」并确认主对话中的短指令 |

**一步对应一个能验收的结果。** 例如，项目要弄清训练目标，本步只核对两个损失项的归一化。读公式、看代码、让 Gemini 找反例、实际复算都在这一步内。核验一条答复后显示「回复已核验」。对照验收条件确实做完了，再记录结果，按需开启下一步。已经完成的步骤可以在顶部进度里回看。

1. **在主对话推进。** 开始、验收条件变化、核实了新事实、完成或切换步骤时，Codex 可以更新这份本地记录。右栏在线时会刷新。你也可以直接「编辑本步」，或点「请 Codex 对齐进度」。已有草稿遇到本步变化会保留原文，让你先核对。其他对话只更新项目里程碑时不会打断输入。
2. **在协作里讨论。** 开启「向 Gemini 提问时附上本步摘要」后，普通提问会带本步任务、验收条件和已确认进展。点眼睛能检查实际发送内容。项目目标和里程碑不会自动加入提问。普通回复不会逐条插进主对话。Codex 主动查本步待核验时，也能看到未手动标记的待核验回复。
3. **临时岔开就点「单独聊」。** 草稿、附件和历史分开，提问不带本步摘要或项目记忆，仍沿用启用的通用偏好和项目型号。只有主动「交给 Codex」的条目才进入主任务的待核验列表。回到协作恢复原草稿。单独聊记录仍保存在同一个本机数据库里。
4. **换话题和换项目。** 开新一步后，上一轮讨论留在时间线，只有必要的已核实背景才带入下一步。另开一条 Codex 对话会有自己的步骤和聊天。切到其他项目时，目标、进展和提问记录均隔离。

## 把主对话的一句话交给 Gemini

- **选中后点一次**　若装有可选的「Orca 选中提问」，保持本对话的 Gemini 侧栏展开，选中主对话里的文字，点「在 Orca 协作中提问」。它在原菜单旁绘制第三项，需要独立的 macOS 辅助功能授权。只有点击后才读取选区，成功后原文只进入本机草稿。
- **内置入口**　选中文字，点 Codex 自带的「添加到对话」，在主对话发送「给 Gemini」。只把这次选中的原文放进本机协作草稿，可修改或移除。你可以连续引用多段，输入问题后点发送才提交给 Gemini。仅问「这句话什么意思」会继续留在主对话。
- **直接拖入**　如果客户端支持跨面板拖动纯文本，可直接把选中文字拖到右栏。
- **macOS 服务**　在原生或兼容面板已显示时，若系统「服务」菜单提供「引用到 Gemini」，也可以直接使用。该服务限定为 Codex 应用按需触发，不监听剪贴板。它会确认只有一个可用目标，且原文能在该对话最近的主对话消息中核对。无法确定时会停下，不猜测目标。详见 [Apple 的服务注册说明](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/SysServices/Articles/properties.html)。

选区小工具和 macOS 服务共用本机核对逻辑。先确认唯一目标，再对照本项目的同一条对话。按需查看最多 48 轮摘要和最近 10 轮已记录的进度说明。遇到「未匹配，请拖入」，可以选单条消息重新尝试，或把原文拖进目标面板。核对只在本机发生，候选消息不会进入草稿。Codex 内置按钮行为保持不变，使用的入口见 [OpenAI 的 MCP 扩展规范](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#mcp-app-entrypoints)。

## 确认原生侧栏

升级本地插件后，先保存工作，等正在运行的任务结束，用 **⌘Q** 完整退出 ChatGPT 桌面端。重新打开后回到这条 Codex 对话，说「验证原生 Gemini 侧栏」。这个检查只打开界面，不向 Gemini 提问。更新后的加载步骤见 [OpenAI 本地插件指南](https://developers.openai.com/plugins/build/plugins#install-a-local-plugin-manually)。

- **会话面板**。如果当前客户端的添加标签页菜单列出了「Gemini 协作」，可直接从那里打开。看到嵌入卡片时，点右上角的展开按钮。只有宿主允许展开时才会显示该按钮。
- **文件入口**。也可在 Codex 对话中打开随附的 `Gemini 协作.orcaduo`。若出现查看器授权，选择「Gemini 协作」并仅允许本次。它不含用户数据，插件只检查启动文件的名称和宿主标识，不读取文件内容。看到纯文字说明时，当前窗口仍未用插件打开。
- **验收**。先确认顶部有「单独聊」和当前步骤或「对齐项目进度」。再点下方型号名称，选择「模型与版本」，查看「面板连接」。显示「原生插件 · 会话侧栏」并能打开菜单，就完成了界面和交互验证。显示「兼容页签」时仍可在当前项目里用 Gemini。打开、查看型号都不会改变你的选择。

核对状态时，只在本机内存保留近期的连接阶段、显示方式、入口类型和宿主类别，不记录用户点了哪个控件。切走或关闭后最多约 10 秒清除在线状态。检查工具显示的是本机汇总，在主对话中说「检查当前对话的原生侧栏状态」可查本对话。

## 常用入口

| 想做的事 | 在面板中的位置 |
|---|---|
| 选择分工 | 输入框左下角的「自动分工」。输入问题后会显示建议的角色。可指定「仅本轮」或「此项目」 |
| 只为文字任务选模型 | 点模型名 → 写作专用型号。默认跟随项目，指定后只对文字主笔、轻润色生效 |
| 切换 Gemini 型号和推理强度 | 输入框右下角的模型名。点「模型与版本」查看完整 ID、登录状态和 CLI 版本 |
| 调整记忆、习惯和项目约定 | 右上角 **… → 记忆与偏好**。点文字编辑，点开关控制共享 |
| 决定要给 Gemini 看什么 | **＋** 选择项目文件、Git 差异、主对话摘录或项目摘要。点**眼睛**预览完整提问 |

在主对话里直接说「请 Gemini 找反例」「核验 Gemini 待办」「同步 Orca 的项目列表」「把这条习惯同步给 Gemini」也可以。处理待核验时仍由当前 Codex 对照原始材料、代码和实测，再把公开结论关联回 Gemini 的回答。

## 怎么用好两位助手

在 Codex 主对话中说「请 Gemini 根据下面的数据给导师写条微信，你只核对事实和语气，保留好句」。也可以直接在协作面板输入。打开面板、选择型号、打字或预览都不会调用模型。只有提交后才会把预览里的内容传给 Gemini。

| 场景 | Gemini | Codex 接回后 |
|---|---|---|
| 消息、邮件、周报和组会发言 | 文字主笔，直接给一版能用的成稿 | 核准数据、称谓、时间、因果与承诺，保留合适的原句 |
| 已有原稿 | 轻润色，保留作者的表达 | 逐句对照。只要读者反馈就不代写 |
| 概念没讲透 | 换个讲法，沿用原例 | 验算公式、符号和边界。自己推时只提示一步 |
| 代码、推导、实验 | 复核，给最小测试。找反例时先确认条件 | 看原始资料，在项目里执行验证，记录实际结果 |
| 需要不受现有结论影响的第二解 | 手动选独立分析，跳过项目记忆及协作历史 | 先独立判断，再对照证据解决分歧 |

自动分工只在本机分析提问开头的任务描述，最多 480 个字符。不会用附件、旧对话或记忆来选择分工，也不因此截短实际发送的正文。先写要求，空一行再放材料。多意图或否定句可能误判，点左下角随时改选。「一起分析」固定为通用协作。只改排版时优先在主对话本地核对。面板里的「只排版」「一步提示」「读者反馈」是给模型的约束，输出仍需检查。

**文字专用型号由你指定。** 默认关闭。设置后输入框会显示当前任务实际选取的型号。切换到复核、找反例等任务后恢复项目型号。只排版、只提示或只给读后反馈也沿用项目型号。选「跟随项目模型」即可取消。指定的型号不可用时停止发送，等你手动改选。编辑待确认请求时保留原选型号，期间手动换型仅影响本轮。

## 你来掌控发送

- **模型、推理强度、历史轮数和确认方式**按项目保存。生成中改型号只影响下一轮，型号不可用时不会自行降档。
- **直接发送**允许 Codex 在你委托协作后提交问题。点击可改为**发送前确认**。此时 Codex 起草的问题会等你点「检查并编辑」，核对文字、材料和型号后按 ⌘ Enter 确认。你在面板中主动输入的新问题仍用 Enter 发送、Shift Enter 换行。
- **交给 Codex**会标记待核验。支持回填草稿的宿主可把短指令放进主对话输入框，由你确认。只支持直接回传时会先显示确认。兼容页签会给出可复制指令，你也可以在主对话说「核验 Gemini 待办」。
- **最近 2 轮**默认为同一步里最近两轮已完成的 Gemini 问答，单独聊只沿用单独聊的历史。可改为 0、1、2、4 轮。原文包括已完成的协作提问、Gemini 回答和对应的 Codex 核验。旧附件不自动重发，旧回答里的引文可能仍然保留。「精简历史」默认关闭，只有开启时才节选旧消息。超出上限时会提示调整。
- **用量**分两处。发送前显示文本估计值。发送后点回复下方的 token 数，查看 Antigravity 实际返回的输入和输出用量。CLI 自身有运行开销，账号额度以服务商记录为准。

## 记忆如何同步

通用偏好跨项目沿用，项目记忆只在同一项目的协作对话中使用。启用的条目会随下一次问题发给 Gemini。协作 Skill 可读取同一份已启用的条目。**独立分析**保留通用偏好，跳过项目记忆和协作历史。点「在此项目共享」可同时暂停两类记忆。如果只想发送题面，选独立分析，关闭已启用的通用偏好，移除附件和引用，再检查发送预览。

- 点条目可改字或删除。后续按相同编号同步会保留手动修改、关闭和删除。删除共享条目不会清除已经发送的问题、旧回答里的引文、备份或 Codex 自身的记忆。
- 点已核验结论下方的笔记图标，可将结论编辑后存到本项目。此入口默认不勾选「随提问发给 Gemini」。
- 新的习惯可在面板里直接改，或在 Codex 主对话说明「这条只用于本项目」或「这是通用偏好，同步给 Gemini」。同步时由 Codex 选择可共享的内容，保留在本机协作库里。不会在后台复制完整记忆文件、历史聊天或向 Google 账户写入全局设置。
- 项目摘要始终按需附加。新项目第一次使用会按当前工作目录加入。项目改名、增删后可说「同步 Orca 的项目列表」。桌面版的「跟随 Codex」跟随最近打开面板、发起提问、更新步骤或写回结论的线程。手动切换、正在编辑或弹窗打开时避免跳走。

## Colab 和本机

底栏的「Colab 优先」供 Codex 安排训练、批量推理和耗时计算。项目可切换到「本地优先」或「每次询问」。「刷新状态」只查询余额和实例。小测试、调试或不适合外传的材料可留在本机。具体训练需要明确任务，切换偏好不会启动实例、上传代码或改动订阅。聊天模型仍由各自的服务提供。

## 显示异常时

1. 在 **… → 协作设置** 底部确认「Codex 原生插件」「右栏兼容页签」或「本机桌面」。原生入口由当前 Codex 客户端控制，注册成功不代表当前窗口已渲染。若在线但缺少入口，先保存工作，再重新打开 Codex。
2. 如果提示打开请求排队，回到发起请求的 Codex 对话后再看。若一次性链接已经过期，或看到旧页签提示断线，在主对话说「用兼容页签打开本对话的 Gemini 面板」。旧的本机链接不能长期收藏。遇到请求中断先查看记录，避免重复发送。
3. 如果 Codex 或其他插件也出现异常，先运行「检查协作状态.command」。全局 `enable_mcp_apps` 是实验渲染开关，可能影响其他 MCP 插件。需要排查时先保存工作，双击「关闭 Codex 实验渲染.command」，再重开 Codex 验证。兼容页签、Skill、项目和本机记录仍保留。需要恢复时运行「恢复 Codex 实验渲染.command」。
4. 若 Gemini 登录过期，在终端执行 `~/.local/bin/agy login`，之后刷新型号列表。若型号或只读配置无法核对，程序会停止这一轮，请先核对 CLI 版本和账号。
5. 需要跨项目查看时用「打开协作台.command」。桌面版按 ⌘1 返回项目协作，⌘2 进入独立任务，⌘R 重新连接。若旧版本仍开着，先保存未发送的输入，退出旧窗口后重开。

## 数据边界

面板展示公开的分工、提问、回答和核验记录。它不会复制全部 Codex 聊天、读取内部推理或修改 Codex 客户端。主流程用临时目录内的 Antigravity 文本分析配置，限制文件、命令、网址与 MCP 操作。Codex 负责读项目、执行和验证。一次提问使用一次 CLI 会话，可能消耗 Google 账户额度。停止后，已经提交的部分仍可能计入用量。

数据库和备份位于 `~/Library/Application Support/Orca Duo/`。步骤、协作记录、发送文本、共享记忆、项目目标、项目摘要、引用和草稿为本机明文，受当前系统账户权限保护。未发送的普通草稿在本机暂存，过期 7 天后不再恢复，在下次清理时移除。不同窗口编辑同一草稿时会提示冲突。不要把数据库、本机连接文件、个人凭据或敏感材料发给他人。清空当前协作会同时删除本对话的步骤、协作和单独聊记录、引用及两份草稿。项目目标、已同步的里程碑、本机备份、Codex 主对话、服务商或 CLI 保存的历史仍保留。

本机服务仅监听 `127.0.0.1`，使用短时单次票据与分对话会话。当前线程的右栏只访问本对话所属项目。桌面版可以主动切换其他已关联项目。「独立任务」保留原有双模型并排、联合分析和交叉质疑，会另起 CLI 会话，按任务单独提供材料。它不继承主面板的协作记忆和历史。

## 源码、构建与验证

这是基于 [stablyai/orca 固定版本](https://github.com/stablyai/orca/tree/42d8a81cfc901d6678f35c6b46e1ace500c3abe2) 的非官方衍生工具。复用了 runs、messages、tasks 的数据结构、任务依赖检查和模型图标，并改写了后继任务释放逻辑。集成层、交互页、Swift / WebKit 窗口和 Antigravity 调用由本项目实现。没有包含上游全部终端、远程运行、worktree 或移动端功能。

- `marketplace` 是可由 Codex CLI 安装的本地插件源，见 [Codex 插件扩展](https://developers.openai.com/plugins/build/extensions) 和 [会话入口规范](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#thread-entrypoint)。`gemini-collab/scripts/native.py` 提供线程入口和 MCP App 资源。当前线程从宿主元数据获取，界面句柄和原文以界面专用数据传递。
- `scripts/panel.py`、`side/service.py`、`side/store.py` 负责当前会话命令、认证、项目和消息。`side/memory.py` 只读写经整理的条目。`side/agent.py` 与 `orca-review.md` 使用 [Antigravity 的自定义智能体配置](https://antigravity.google/docs/subagents/?tab=cli) 和[单次操作权限控制](https://antigravity.google/docs/permissions/?tab=cli)。`compute.py` 管理项目算力偏好和 [Colab CLI](https://github.com/googlecolab/google-colab-cli) 的只读用量查询。
- `side/web` 为原生面板、本机兼容页签和桌面项目视图共用的界面。`main.swift`、`ui`、`duo.py` 还包含可选的独立任务。不要把本项目的数据库与上游 Orca 数据库混用。
- Orca 的 MIT 许可位于 `gemini-collab/scripts/ORCA-LICENSE`。图标、Markdown、内容过滤和公式库许可位于 `ui/LUCIDE-LICENSE`、`side/web/LUCIDE-LICENSE` 与 `side/web/vendor`。

### 资源占用与流式回复

侧栏按原频率更新进度和在线状态。服务通过 SQLite 的 `data_version` 检查外部写入。版本未变时只检查引用是否过期等必要信息。查询连接不保留读事务，最多记录 32 组状态版本，超过约 45 秒没有状态读取就回收连接。仅使用原生侧栏时，暂停访问约 15 分钟且没有待确认、运行、停止中的请求或型号刷新，服务可以退出。桌面与浏览器连接保留原有的 8 小时空闲限制。原生页面在下次读取状态时可重连，不会自动重发提问。

选区核对按需启动一次本机 Codex CLI 读取记录，分批核查并限制单批大小和总时长。此过程不改变全局实验开关、Gemini 型号、上下文深度或历史压缩开关。

回复生成时，服务将可见文字的新增部分按本对话和请求编号写入 `answer_chunks`，并在读取时按顺序组合。只有前面的文字发生变化时才替换这次预览。正常结束时，在同一笔事务内保存正式回答并清掉分段。停止或中断时保留已提交的预览。预览上限沿用 16 万字符，正式回答独立保存。升级只增加表，旧记录继续可用。需要回退代码时，请在本版没有正在执行的请求后再操作。

### 构建与本机安装

已经安装好时无需执行以下命令。需要重新构建时，使用带 Apple 开发者命令行工具、系统 Python 3.9 或更高版本的 macOS，准备好已登录的 Codex、Antigravity CLI 和可选的 Colab CLI。先检查 `codex --version` 和 `~/.local/bin/agy --version`。验证的 Antigravity 版本为 1.6.1。命令均从源码目录执行。

```sh
/usr/bin/python3 -I test_collab.py
/usr/bin/python3 -I tests/budget.py
/usr/bin/python3 -I tests/performance.py
/usr/bin/python3 -I tests/performance.py --http
/usr/bin/python3 -I tests/reconnect.py
./build.sh "$TMPDIR/OrcaDuo-build"
```

构建产物位于 `$TMPDIR/OrcaDuo-build/Orca Duo.app`，编译脚本将最低系统版本固定为 macOS 13.0 并检查可执行文件和签名。使用构建机器的 CPU 架构，只做本机临时签名，未经 Apple 公证。优先使用本机安装版。

构建目录还会生成可选的 `Orca Gemini Quote.service`。它依赖本机 Skill 和用户主动打开的当前对话面板。安装在 `~/Library/Services/` 后由系统的「服务」菜单按需调用。替换前先确认旧版来源并保留备份。服务注册细节见 [Apple 服务开发指南](https://developer.apple.com/library/archive/documentation/Cocoa/Conceptual/SysServices/Articles/providing.html)。

若需要重装插件，先保存工作，等待正在运行的请求结束。保留旧版本和数据库备份后执行下列命令。安装器会将已存在的同名 Skill 和插件源备份在应用支持目录，再通过官方 CLI 注册本地插件。它不改变全局 MCP 渲染开关。桌面应用需要单独从构建目录安装到用户的 Applications，旧版进程退出后再打开新版。源码不含账户凭据、个人偏好、项目清单或数据库。

```sh
/usr/bin/python3 -I "$HOME/.codex/skills/gemini-collab/scripts/panel.py" shutdown
/usr/bin/python3 -I install-plugin.py
/usr/bin/python3 -I "$HOME/.codex/skills/gemini-collab/scripts/doctor.py"
```

第一次安装时跳过首行。`shutdown` 会断开面板，遇到已有运行任务会退出，需先检查状态。实验渲染仅在愿意接受影响其他 MCP 插件的风险时再通过 CLI 或随附脚本开启。安装后用新会话检查，必要时保存工作后重新打开 Codex。

### 进度交接

主对话用 `gemini_status(view="progress")` 读项目和本步，以 `gemini_progress` 带最新 revision 更新。工具尚未刷新时，在原对话的工作目录用 `panel.py progress` 和 `panel.py progress --save` 读写相同数据。后者从标准输入接收 JSON。start 和 advance 需要 title、criterion，finish 和 advance 需要 result。advance 在同一事务内关闭旧步并创建下一步。每条问答和核验绑定原步骤。只在面板手动调整分享设置。

`project_direction` 每个项目只存一个目标和一项已发布里程碑。每个房间只有一个未结束步骤，`turn_scope` 固定每条记录的归属。老消息保留在原时间线。单独聊与主任务按频道分开查询，模型调用在同一房间中串行处理。面板显示最近 12 个已完成步骤，主对话进度查询保留最近 3 个，待核验列表分批显示最近 8 条。

### 回归测试

`test_collab.py`、`tests/budget.py` 和 `tests/performance.py` 使用隔离的测试库，不请求模型。性能测试默认刷新 1000 次，`--http` 通过临时回环端口模拟客户端。它检查页面不变时没有重复构建快照、SQLite 日志没有增长、新引用和新进度能在下次刷新时出现。另有 120 次模拟分段写入、40 次读取和完整回答核对。耗时用于同机对照。`tests/reconnect.py` 在临时目录启动三次服务，检查两个频道的草稿和两条引用。可传入受信任的前一版脚本目录来模拟升级。

界面测试需要 Node、可解析的 Playwright 包和已安装的 Chromium 或 Google Chrome。`ORCA_CHROME` 可指定浏览器可执行文件。`ORCA_TEST_DIR` 可指定已有的截图输出目录。

```sh
/usr/bin/python3 -I tests/selection.py
/usr/bin/python3 -I tests/native_event.py
/usr/bin/python3 -I tests/native_event.py --code-mode
node tests/ui.cjs
node tests/checkout.cjs
node tests/tasks.cjs
ORCA_TEST_ENGLISH=1 node tests/ui.cjs
ORCA_TEST_ENGLISH=1 ORCA_TEST_SERVER=actual node tests/ui.cjs
ORCA_TEST_SERVER=actual node tests/ui.cjs
ORCA_TEST_SERVER=modern node tests/ui.cjs
ORCA_TEST_SERVER=actual ORCA_TEST_RENDERER=1 ORCA_DENSITY=2 node tests/ui.cjs
```

带 `ORCA_TEST_SERVER` 的命令用临时 CODEX_HOME 安装本地插件，与真实 Codex App Server 和临时会话通信。宿主外壳和 Gemini 答复使用测试替身。验证自动分工、专用型号、临时覆盖、主题切换、窗口宽度、输入法、跨页签草稿、项目记忆、实际资源加载和关闭实验渲染后的回退。英文测试另查语言切换、项目偏好、原文保留、交回主对话前的确认和示例订单数。它们不能证明某个 Codex 桌面版本一定会呈现原生面板。

`tests/native_event.py` 在临时目录使用固定的本机 Responses 数据，分别验证普通工具、代码模式的 `item/started` 与 `item/completed`。两个事件需包含 `mcpAppUi` 和 `preferredModelDisplayMode: fullscreen`。源码对应 [Codex 的 MCP 事件](https://github.com/openai/codex/blob/main/codex-rs/core/src/mcp_tool_call.rs) 与 [桌面显示模式](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#display-modes)。首屏由插件在宿主握手完成、面板布局可见后报告。独立网页请求没有原生会话权限。

加上 `ORCA_TEST_RENDERER=1` 时，临时浏览器加载协作界面，记录 180 次无变化刷新前后的 JavaScript 堆、布局、事件监听和消息区变动，再显示 40 段合成文本。测试保留正式的流式接收、存储与刷新代码，只替换外部模型调用。统计反映这一测试页面的行为，无法推算整个 Codex 宿主的内存。

额外的 SDK 互通测试用 `ORCA_TEST_APPBRIDGE=1 ORCA_TEST_SERVER=actual node tests/ui.cjs`，另一轮将 actual 替换为 modern。测试环境需可解析 Playwright 和 esbuild 0.27.7、@modelcontextprotocol/ext-apps 2.2.0、@modelcontextprotocol/client 和 core 2.6.0、zod 4.6.7。这些依赖只给测试宿主使用，不随最终应用分发。它们在临时目录中运行，测试两组会话、标准消息通道、主题、弹层与关闭事件。
