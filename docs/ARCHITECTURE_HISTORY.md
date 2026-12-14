# 游戏圈动态的架构沿革与代码去留

审查截至 2026 年 12 月 14 日 [#295 上线版本](https://github.com/fallw1nd/daily-game-brief/commit/d316b3c263ae0194f440d9f6c5a58cf2f1a0d7b6)。下文的“本次”指后续阅读体验迭代。查阅 [200 项改进](READER_IMPROVEMENTS.md)、[前端验收路线](FRONT_PAGE.md) 或 [当前发布机制](AUTOMATION_ARCHITECTURE.md)。

**读者用几分钟扫完一份日报，最怕选错期、看不清依据、查证后找不到刚才读到的位置。** 这三件事分别由期次身份、证据记录和浏览器历史保证。一个“可删除”的回退往往仍在保护旧刊。可直接清掉的部分主要是已经完成迁移的临时开关、只修正过两条记录的一次性补丁和没有调用者的实现。

## 审查范围

取 `main@d316b3c2` 和同时拉取的远端引用。Git 历史完整，无浅克隆边界。按下表从上到下去重，每个提交只归入首个命中的集合。表中的“可达”包含祖先，合并提交本身也计入。

| 可达集合 | 新增提交数 | 如何解读 |
| --- | ---: | --- |
| 主线 | 1,243 | 两个根提交 `1f5af077` 和 `4db32ad7`，30 个合并提交 |
| `automation/state` 扣除主线 | 2,953 | 状态记录与恢复历史，单独分析 |
| 所有 PR 头扣除前两项 | 676 | 含压缩合并前的分步提交与未合入分支 |
| 其他远端分支余集 | 587 | 试验、工作分支及其他历史 |
| **合计** | **5,459** | **447 个远端分支，184 个 PR 头，0 个标签** |

- 主线按第一父链观察 1,042 次变化。735 次只写 `public/`，305 次涉及其他目录，两次树内容未变。157 次涉及脚本，70 次涉及 GitHub 配置，54 次涉及 `src/`，路径分类允许重叠。脚本与 GitHub 配置有 63 次一起变更。排查发布语义要同时看调用者和工作流。
- 对照 GitHub 查询结果、184 个 PR 的元数据及对应 Git 头。179 个已合并，均找到主线合入提交。161 个结果树与最后的 PR 树完全相同。18 个有差异，其中涉及 `src/`、`scripts/` 或 `.github/` 的只有 [#2](https://github.com/fallw1nd/daily-game-brief/pull/2) 和 [#14](https://github.com/fallw1nd/daily-game-brief/pull/14)。[#2](https://github.com/fallw1nd/daily-game-brief/pull/2) 合入时主线还带有媒体采集实现，[#14](https://github.com/fallw1nd/daily-game-brief/pull/14) 合入时还带有媒体工作流和发布器修正。不能把这些并行变更归给 PR 的作者。
- 未合入的 [#60](https://github.com/fallw1nd/daily-game-brief/pull/60)、[#61](https://github.com/fallw1nd/daily-game-brief/pull/61)、[#108](https://github.com/fallw1nd/daily-game-brief/pull/108)、[#128](https://github.com/fallw1nd/daily-game-brief/pull/128) 已关闭，[#137](https://github.com/fallw1nd/daily-game-brief/pull/137) 在快照时仍打开。[#61](https://github.com/fallw1nd/daily-game-brief/pull/61) 与 [#62](https://github.com/fallw1nd/daily-game-brief/pull/62) 的头提交同为 `f88828ff`，实际生效依据是 [#62](https://github.com/fallw1nd/daily-game-brief/pull/62)。因此 184 个 PR 对应 183 个不同的头提交。
- 精读 36 个关键 PR 的背景与差异，再按路径和符号追溯替换、回退和修复。下文引用的是这些关键节点及必要的直接提交。完整计数不代表逐行人工评阅了每个自动提交。已删除且任何可见引用均无法到达的对象、仓库外的本机脚本和未公开的使用记录无法查证。

## 从单期页面到可复核的日报

| 节点 | 当时要解决的问题 | 仍然影响今天的决定 |
| --- | --- | --- |
| 8 月 22 日，`1f5af077`、`476e7673`、[#1](https://github.com/fallw1nd/daily-game-brief/pull/1) | 单期页面要接收按时生成的内容，还要让旧链接可用 | `latest.json` 定位当前中文刊，`manifest.json` 提供索引，`archive/` 保存有身份的原期。文章按期次和条目 ID 寻址。内置的 8 月 21 日晚报只作经典版离线样刊 |
| 8 月 26 至 29 日，`dcd9ccdd`、[#11](https://github.com/fallw1nd/daily-game-brief/pull/11)、[#16](https://github.com/fallw1nd/daily-game-brief/pull/16) | 把线索、已读证据和发布事实分开，延迟任务也要找到原来的包 | 采集、打开证据、编辑预处理、封包分工。正式流程沿用 `news-discovery-shadow.yml` 这个旧名，生产包 v3 内的编辑输入为 v2。提交要与包的 Git blob 身份相符。旁路观测另有 `source-shadow-observation.yml` |
| 8 月 29 至 30 日，[#49](https://github.com/fallw1nd/daily-game-brief/pull/49)、[#50](https://github.com/fallw1nd/daily-game-brief/pull/50)、[#51](https://github.com/fallw1nd/daily-game-brief/pull/51)、`e5be36c7` | 增加英文阅读，避免更正中文后展示过期译稿 | 中文稿承载事实，英文覆盖稿经过事实、原文、译文摘要校验。英文不可用时中文仍可读。无指定期号时英文首页找最新可用稿，指定期号时明确提示缺译 |
| 8 月 29 至 31 日，[#40](https://github.com/fallw1nd/daily-game-brief/pull/40)、[#43](https://github.com/fallw1nd/daily-game-brief/pull/43)、`a9867fb6`、[#62](https://github.com/fallw1nd/daily-game-brief/pull/62) | 有任务跨过截点，发布、部署、媒体与英文的状态也可能不同步 | 上海时间前日 10:10 后至当日 10:10 含截止点，计划 12:00 发布。重试绑定指定期次。保留早晚报和首份日报的旧窗口供重放 |
| 9 月，[#109](https://github.com/fallw1nd/daily-game-brief/pull/109)、[#121](https://github.com/fallw1nd/daily-game-brief/pull/121)、[#124](https://github.com/fallw1nd/daily-game-brief/pull/124)、[#133](https://github.com/fallw1nd/daily-game-brief/pull/133)、`a1d92017` | 编辑投递、发布会续包或降级失败后只恢复未完成的部分 | 发布会以事实 ID 核验覆盖，重复呈现共用原报道。编辑重试和人工二次发布各有授权与状态边界。保留同包恢复、无合格事实时停发的判断 |
| 9 月至 10 月，`ef7a1201`、[#196](https://github.com/fallw1nd/daily-game-brief/pull/196)、`551926e5` | 一篇合格媒体稿能支撑有限陈述，一个网址也可能包含不同事件 | 直接证据、媒体报道、明确转述官方、独立多源和未经证实分开处理。保留原始证据顺序及追踪状态。不能按来源网址简单去重 |
| 10 月 1 至 2 日，[#186](https://github.com/fallw1nd/daily-game-brief/pull/186)、[#188](https://github.com/fallw1nd/daily-game-brief/pull/188) | 已有后续刊号后补发缺刊 | 展示刊号，按刊期 ID 排序。补刊不覆盖当前刊。历史插入受单独流程约束 |
| 9 月至 11 月，[#113](https://github.com/fallw1nd/daily-game-brief/pull/113)、[#177](https://github.com/fallw1nd/daily-game-brief/pull/177)、[#197](https://github.com/fallw1nd/daily-game-brief/pull/197)、[#204](https://github.com/fallw1nd/daily-game-brief/pull/204)、[#206](https://github.com/fallw1nd/daily-game-brief/pull/206)、[#270](https://github.com/fallw1nd/daily-game-brief/pull/270) | 只查日历尾部会漏掉临时新增的发售，全量证据又会挤占编辑包 | 保留完整 15 天发现、分页和原始平台证据。展示时按游戏与日期分组。重点元数据须匹配本期完整快照，组内只选中部分平台时回退全量 |
| 9 月至 12 月，[#180](https://github.com/fallw1nd/daily-game-brief/pull/180)、[#254](https://github.com/fallw1nd/daily-game-brief/pull/254)、`a43d6f7e` | 商店图可能串到同名产品，并发媒体任务会遇到已更新的归档 | 保留产品身份检查、缺图原因、人工图注保护。推送竞争时检查目标是否已接受，必要时基于最新主线重新生成。直接重放已生成的 JSON 会盖掉并行修订 |

### 为什么生产状态要单独看

1. [定时手册](SCHEDULED_TASK_PROMPT.md)和[自动化架构](AUTOMATION_ARCHITECTURE.md)分别描述编辑与 GitHub 的职责。10:10 封包，10:20 首轮编辑，11:00 看门狗，11:10 媒体恢复，11:20 第二轮编辑，11:40 降级，12:00 为计划放行时间。任务实际到达可能更晚。时间表不能替代指定期次与证据包校验。
2. 12 月 14 日的 `6d12ee46` 写入当日日报。随后 `bb831f71` 修改的是 11 月 10 日旧稿。直接把最近改动的 JSON 当成今日头版会发生错期。
3. 状态分支截点 `507c8121` 有单独的修订流程。在修订待处理时，前一版仍可以在线。部署验证要对准主线提交、Pages 运行和公开资源。[#295](https://github.com/fallw1nd/daily-game-brief/pull/295) 的[部署记录](https://github.com/fallw1nd/daily-game-brief/actions/runs/49233030615)与这次前端发布对应。保留 `77760d0f` 按运行尝试隔离制品的措施，勿靠重发内容修复页面问题。

## 阅读架构为什么会有这些分支

| 能力 | 来历和现实约束 | 本次取舍 |
| --- | --- | --- |
| 默认首页与经典版 | [#111](https://github.com/fallw1nd/daily-game-brief/pull/111) 将阅读样例切成默认入口。`488ab180` 随后按路由拆分。中英文经典版仍可通过 `?view=classic` 打开 | 两种语言的经典版共享顶栏和往期区。默认阅读、经典、周刊入口独立。分块失效可以重试或改走另一个入口，避免再次请求同一个失效模块 |
| 先读正文 | [#232](https://github.com/fallw1nd/daily-game-brief/pull/232) 处理导航失败导致无法打开原期、超时覆盖不全、错期响应和旧请求晚到 | 正文、目录、搜索各自可失败和取消。目录滞后时保留正文及重试，隐藏无依据的期次边界。两种视图均按需加载全文搜索索引 |
| 主题与跨期返回 | `c634235b`、[#258](https://github.com/fallw1nd/daily-game-brief/pull/258)、[#260](https://github.com/fallw1nd/daily-game-brief/pull/260)、[#262](https://github.com/fallw1nd/daily-game-brief/pull/262)、[#263](https://github.com/fallw1nd/daily-game-brief/pull/263)、[#268](https://github.com/fallw1nd/daily-game-brief/pull/268)、[#271](https://github.com/fallw1nd/daily-game-brief/pull/271)、[#273](https://github.com/fallw1nd/daily-game-brief/pull/273) 逐步补全别名、日期、分享、焦点、本机常看与双语搜索 | 只合并已审别名。分享白名单排除本机收藏和其他检索词。查询更新替换当前记录，转去原期才增加浏览器历史。恢复时同时核对筛选、页数、焦点和行位置 |
| 日报版式 | [#292](https://github.com/fallw1nd/daily-game-brief/pull/292)、[#295](https://github.com/fallw1nd/daily-game-brief/pull/295) 确定用手机快速浏览，桌面展开深读。旧样例中的新闻速览宽度已失效 | 头条来自指定 ID。`readingPlan` 为正文、换篇和目录建立相同顺序。侧栏展示发售索引，正文下方的完整日历、风向和往期保持同宽。见[侧栏验收](FRONT_PAGE.md) |
| 每周风向与完整周刊 | [#294](https://github.com/fallw1nd/daily-game-brief/pull/294) 隔离正式稿、模拟试刊和离线导出。[#295](https://github.com/fallw1nd/daily-game-brief/pull/295) 中 `91fdfa8b`、`6e77b5b6` 把风向接入头版 | 风向突出一个主题，预测必须与相同原报道有关。完整周刊还保留多话题、日程、旧锚点和离线文件。两者复用周数据。离线导出不依赖在线字体或额外请求 |
| 主题和动效 | `7dabaf76`、`ebd91a78` 先在经典版使用动画库。`d83885e0` 至 `65180736` 加入九色，`555cceee` 打通启动主题 | 默认跟随系统，用户操作后再写偏好。经典版只显示五个可选色，不覆盖其余四个旧值。首屏内容无需等待动画，保留减少动态效果及键盘路径 |

### 在真实归档里反查旧假设

- 截点有 126 份中文刊，含 10 期早报、10 期晚报和 106 期日报。8 月 31 日过渡刊从前一晚 17:00 开始。9 月 25 日、9 月 28 日和 10 月 1 日分别是第 52、51、50 期。按自增编号推算前后期会颠倒这三份简报。
- 英文可用 120 期，4 期缺稿，2 期未通过校验。最新中文为 12 月 14 日，最新可读英文为 12 月 10 日。旧版 `lang=en` 混用“当前中文”和“可用英文”会误导翻阅。两个期次入口都保留。
- 1,453 条报道中，官方 271、媒体报道 512、媒体转述官方 542、多源核实 107、未确认 21。592 条无 `eventKey`，151 条无 `sharedFactFrameDigest`。旧记录缺少后来新增的字段，不能直接用今天的必填项回删历史。
- 3,369 行日历包含往期沿用，不能当作独立游戏数。9 期无日历，8 期可向前找到快照。只在最近非空快照里取本期之后第 1 至 15 天，保留原期与复核提示。4 行含多日期，另有 100 行使用 `launch`、`port` 或 `platform launch`。旧值仍要能显示。
- 44 条报道和 185 行日历没有可用配图。保持缺图原因及纯文字路径。首批旧稿曾把主体与标题分栏，头版连续阅读时要从本条已核名称补足识别信息，避免猜译、重复名称或改写归档。

## 已清理的历史包袱

| 删除或替换 | 为什么现在可以做 | 仍然保留的保障与复查 |
| --- | --- | --- |
| `scripts/lib/editorial-compat.mjs` | [#50](https://github.com/fallw1nd/daily-game-brief/pull/50) 切换双语期间临时放宽输入。[#51](https://github.com/fallw1nd/daily-game-brief/pull/51) 当日撤掉唯一调用。现行合约已独立处理历史形态 | 保留 `editorial-compat.test.mjs`，它验证现行合约。运行双语发布器、投稿、工作流及英文修复回归 |
| 9 月 2 日两条旧图注的专用修复函数、夹具和一次性测试 | `3198c1c6` 降级后，`4f9ac246` 更正标题，遗留旧图注。`241a686e` 加入精确补丁，`edcda280` 已修复两行。两个旧值在修正前各命中一次，当前数据均为零 | 通用图注生成、人工图注保护、归档修订不变。`media-alt.test.mjs` 新增混合图注与重复执行回归。未重写任何历史图注 |
| 追踪原型的构建、检查脚本及专用展示开关 | 固定样本期 10 月 19 日，检查已消失的标题。没有生产或 npm 调用，原型已进入正式路由 | [原型记录](CATCHUP_PREVIEW_LOG.md)标注复现提交。正式追踪、分享、常看与周刊离线导出继续测试 |
| 无内部调用的封装及重复常量 | `assertEditorialSubmission` 的抛错入口已被错误列表替代。`isReviewScoreHeadline`、`mergeCalendarHealth`、`normalizeTitleHintText`、静态样刊的 `sectionOrder` 只余定义。次色变量只剩相互引用 | 继续使用实际校验、评分正则、日历健康更新、成对标题核验及九色。未删公开数据键。仓库以外若直接导入内部函数，需核对脚本 |
| 全局监听 DOM 后向经典版插入语言入口 | `e5be36c7` 时期两种页面没有共享挂载点。现在经典顶栏由同一组件渲染 | 直接渲染语言链接，只订阅导航事件。检查编码过的条目、指定刊期、非法链接和前进后退 |
| 经典版 GSAP 与 React 适配包、远端拉丁字体样式 | 使用范围已经缩到少数入场与分隔线。CSS 和一次性可见性观察即可完成这些效果。外部字体加载不稳定 | 保留版面、时序与减少动态效果，使用本地授权字体。内置样刊静态归入中文经典分块，默认阅读路径不引用它。资源说明见[头版维护](FRONT_PAGE.md) |

## 留待确认的候选

| 项目 | 暂留理由 | 可以退役的条件 |
| --- | --- | --- |
| 9 月的事件账本恢复入口 | `28c3be53` 曾精确修复一次误写，`2d408572` 已还原 26 个事件。`3c0b48f4` 撤销自动调用，但 `apply-editorial-feedback.mjs` 仍有手动环境入口 | 核实外部维护调用。旧参数即使退役也应明确拒绝，防止误入常规写事务 |
| `backfill-english-locales.mjs` | 旧提示只描述早晚报，全量运行可能触发付费翻译和状态改写 | 先确认现行单期修复覆盖操作需求。此次未运行重译 |
| `optimization-cli-smoke.mjs` | 固定旧样本与现行期次限制有冲突，但仍包含续包、反馈与语言修复场景 | 对照现行用例补齐覆盖后再退役。保留期次限制 |
| AM/PM 命令、旧工作流名称和 `?weekly=` | 仍可由手工恢复、旧链接或外部调度使用 | 需要调用方证据及兼容迁移方案。低频不能单独作为依据 |

本次调整的实现入口、实测和复查方法见[头版优化核对表](READER_IMPROVEMENTS.md)。对疑似遗留项先找引入提交和最后一处调用，再用正式数据、旧链接和恢复流程验证。仓库外的定时任务和人工指令无法靠 Git 搜索排除。

## 如何复查

在完整克隆中，用 `git rev-list --count d316b3c2` 核对主线规模。用 `git log --first-parent --diff-merges=first-parent --name-only d316b3c2` 区分内容快照与源码。远端分支和 PR 将继续增长，全图计数只描述上述截点。

```sh
git log --first-parent -S'legacyCompatibleEditorial' --oneline d316b3c2 -- scripts
git diff edcda280^ edcda280 -- public/data
git diff d316b3c2 -- public/data public/media .github/workflows
git log --follow -- src/ReadingApp.tsx
git log --follow -- scripts/lib/edition-publisher.mjs
npm run check
npm run weekly:audit
npm run weekly:export
```

合并前再核对[验收路线](FRONT_PAGE.md)。代码回退和稿件修订分开处理。若主线已经发布新一期，按代码差异回退并重建，保留新一期文件、清单和状态。
