# 每周风向功能接口

风向每周共用一份结果。读者切换时间、查看原报道、打开回看都只读取站点静态数据。数据层位于 `src/outlook/index.ts`。组件和导航由日报阅读页接入，功能包不包含 CSS、模板或 DOM 操作。

## 数据如何生成

沿用[现有归档和生成流程](WEEKLY.md)。新闻小尾巴用于找材料，实际引用取自原日报。`npm run build:weekly` 验证已收录稿并按周输出静态文件，没有正式稿时沿用可核实的摘编。摘编不给出新预测。只有受信编辑环境显式运行 `npm run weekly:build -- --ai` 才会发出模型请求。本次没有添加定时任务或改变发布权限。

新 AI 稿只接受一个主话题和零到一条相关预测，日程需有可信的同主题依据。程序会拦截一部分重复日程和不相干的预测。是否真正提供了新判断仍需编辑核对。已收录的历史稿按原始规则复核，不改正文和当时的预测记录。历史稿有多个话题时，先选与预测共用原报道的进展，再选可信主题相同的进展，平局沿用编选顺序。没有匹配时保留首条进展，预测留空。历史稿的其他判断仍然可以在回看中逐条核对。

未给出预测时，下一周仍可跟进同一主体。优先采用已收录的相关正文。新一周换了话题时，构建器最多补入一条可信的后续原文，按报道日期、主题、标题、来源去重，归档期日较新者优先。后续只在回看中使用，不参与命中判定。程序无法识别所有改标题的转载，仍须核对原始链接。

## 阅读端

- `outlookDates` 是可读周日的降序列表。`loadOutlook(end)` 只加载选定日期，省略时读取最新一周。只接受构建时收录的日期，不拼接文件路径。公开目录不包含试验稿。
- `useOutlook({ enabled })` 返回 `dates`、`end`、`status`、`story`、`retry()`、`select(end)`。默认启用，可在未接近阅读区域时传 false。明确的风向链接仍会加载。正文状态有 `idle`、`loading`、`ready`、`empty`、`missing` 和 `error`。缺期时用 `select()` 主动回到最新一周。
- `story` 含 `start`、`end`、`until`、`storyCount`、`mode`、`lead`、`prediction`、`watch`、`schedule`、`sources`。日期相对于所选周。`watch` 只在缺预测时复用 `lead.unknown`，呈现一次即可。已公布的日期只作为日程。图片可缺省。
- `toggle("sources")` 与 `toggle("review")` 互斥。`openSource(ref)` 仅接受当前内容或当前回看里的引用编号。`source.href` 打开原日报，`source.links` 为报道列出的外部来源。`close()` 先关详情再关面板。选择其他周时清空旧的详情及回看。
- `#outlook` 对应最新一周，`#outlook-YYYY-MM-DD` 对应特定周日。`select` 保留日报日期、语言、检索参数和历史状态，支持浏览器前进与后退。`legacyOutlookHref(new URL(location.href))` 可将旧的 `?weekly=` 转换为日报内周次链接，不会自动跳转。旧的具体预测锚点需要宿主保留对应处理。
- `loadReview(end)` 仅在用户主动查阅时调用。控制器通过 `review.status`、`review.data`、`review.retry()` 返回独立的加载结果。失败可以只重试回看，正文不受影响。切周后迟到的请求不会写入新周。

## 核对

回看仅比较所选周与相邻两周。`results` 包含当周发布的预测，以及上周在当周应核对的预测。`key` 由原始周日和预测编号组成。`forecast` 保存原判断、理由、改变判断的条件及核对标准。`check` 保存核对结果和依据。`followups` 记录上周主话题与后续报道，独立于判断。`sources` 为该区所有引用的索引。

`pending` 表示观察期内。上海时间下周日 10:10 后若尚无下一周结果，返回 `awaiting`。这两种情况的 `check` 均为空。`reviewed` 才会有「验证」「证伪」或「尚无法判断」。缺少报道不能推断事件未发生。正式稿和模拟试验分开，主题归并只依据新闻编号与已核对的键，不能凭同名认定是同一主体。

## 复跑

```sh
npm run build:weekly
npm test -- src/outlook scripts/outlook.test.mjs scripts/weekly.test.mjs scripts/build-weekly.test.mjs
npm run weekly:audit
npm run check
```

测试中的供应商响应由内存模拟。真实档案用于核对原始日期、周次、来源与后续关联。测试不衡量模型的预测水平。
