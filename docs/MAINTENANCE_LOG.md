# Maintenance Issue Log

## MNT-20261202-01 — Issue 114 Pages artifact lookup recurrence

- Issue 114's deployment `46802639618` passed the complete check, build, and artifact upload on `844b0e2a`. Pages found zero artifacts when it looked immediately after artifact `15569036901` finalized. The artifact API subsequently listed the unexpired upload. Both public language archives already served issue 114, but not the bytes from this commit; the updated lead JPEG returned 404.
- A single failed-job retry rebuilt and uploaded `15570158302`, then Pages rejected the two same-name artifacts. A fresh Pages execution is needed, as in MNT-20261111-01. This documentation-only follow-up triggers that existing deployment path without altering the edition, workflow, permissions, or schedule. The timing suggests delayed artifact visibility; it does not prove the GitHub-side cause.

## MNT-20261111-01 — Pages artifact lookup and same-run retry conflict

- UI PR #268 passed the full local check (137 test files / 1,180 tests, data/English validation and production build) and both Verify workflows. Deployment run `42978413076`, attempt 1, built and uploaded the `github-pages` artifact successfully, but the immediately following Pages deployment found zero artifacts. The subsequent artifact API lookup showed an unexpired upload. This is deployment evidence, not a content-validation or UI failure.
- A single failed-job retry rebuilt successfully but Pages then found two artifacts with the same `github-pages` name in the same run and rejected the deployment. Do not repeat that same-run retry as a recovery: a fresh execution of the existing deployment workflow gives a new run/artifact scope. This documentation follow-up supplies a fresh main push without changing the workflow, production schedule, data, permissions, dependencies or validation gates.
- Until a fresh deployment succeeds and the live assets are verified, the topic-search feature is merged but not confirmed live. No artifact deletion or fabricated deployment acknowledgment was used. This incident note records observations and does not establish a new production contract.

## MNT-20261110-01 — Diagnose English source positions before publication

- November 10's initial English overlay used a packet source index after Canonical source selection had collapsed that list to index 0. Chinese published successfully, but later news/calendar continuations had no complete English baseline and produced cascading coverage errors before a separate locale repair restored English.
- The existing submission preflight now reports advisory English source-label errors with the publisher's exact selected-source order, and checks continuation baselines using the archive/retained-presentation fallback. The packet schema and editorial instructions distinguish packet indices from filtered Canonical positions and keep incomplete continuations on the established locale-repair path. No automatic remapping, new publication gate, history rewrite, schedule change, model call or discovery request is introduced.
- Regressions cover sparse/reversed packet indices, canonical URL and additional-source deduplication, non-HTTPS filtering, duplicate/missing labels, valid/missing/partial/stale baselines, retained fallback and actual CLI success despite English warnings. Canonical rejection and final overlay validation remain unchanged.

## MNT-20261101-02 — Preserve validated untouched English in manual overlays

- A Nov1 dry-run repairing one headline and removing a duplicate calendar row preserved all 11 Canonical stories, but rejected English because its scoped draft could not include two later continuation stories absent from the original packet. No degraded draft was submitted.
- The existing authorized manual-revision publisher now retains only byte-unchanged Canonical rows from a validated same-edition English baseline. Explicit new English wins for edited rows; changed omitted facts/copy, stale digests, mismatched edition/window/issue identity, and incomplete final coverage fail closed through the existing locale validator. Calendar presentation is retained only for unchanged rows; removed IDs disappear. An unusable old baseline is never retained but still permits a complete independently valid fresh draft. Ordinary continuation and complete locale-repair behavior are unchanged.

## MNT-20261101-01 — Rebuild media on concurrent publication and avoid DOM setup for Node checks

- Nov1 media run `41268947634` lost a main-branch race after enrichment and full validation, then failed rebasing generated archive/latest JSON. Pin the initially selected edition/record, confirm uncertain push acceptance, and regenerate from fresh main with refreshed dependencies and a full check on each bounded retry. Preserve concurrent news and newer latest; do not rebase generated Canonical data. Upload the final-attempt audit and keep all existing publication/deployment gates. Pass dispatch input through environment variables, validate before workflow outputs, and never interpolate raw input into the always-running acknowledgment shell.
- Regression uses real local Git remotes for concurrent editorial changes/latest advancement, already-applied no-op, unchanged-remote failure, accepted-but-response-lost push, and three-attempt exhaustion.
- Existing CI logs showed roughly 62 seconds aggregate jsdom environment initialization across 127 test files, predominantly Node scripts. Split existing tests into Node and UI projects without removing checks or weakening isolation. Same local 987-test baseline: Vitest 15.34s → 11.02s; aggregate environment 33.98s → 4.45s. These are local measurements, not a CI speed guarantee. Keep recovery/noon waits: observed delayed cron starts make them necessary.

## MNT-20261027-02 — Bound historical corrections and stop invented global scope

- Full archive audit found omitted story regions defaulted to Global, an explicitly overbroad CERO region, elapsed AVA service days written as a future countdown, and a Japan date incorrectly inferred as Beijing. Use the existing source-stated-scope label for omitted regions and degraded fallback; explicit supported editorial regions remain unchanged. Editorial guidance now preserves scope, elapsed-duration meaning and source timezone.
- Early AM/PM archives have no durable packet/state, while news continuation preservation intentionally rejects ordinary factual rewrites. Add an explicit user-authorized `archive_correction` request to the existing Secondary workflow, not a new schedule/publisher: current archive/English blob leases, exact old values, original-source review, strict headline/summary/region allowlist, complete protected-projection comparison, coherent English, generated-alt-only refresh, full check and one commit. Concurrent main writes abort rather than rebase generated data.
- Legacy valid English can have Japanese-only subject metadata; this adapter preserves already-validated presentation rather than normalizing unrelated headlines. Ordinary locale repair behavior is unchanged. No fabricated packets, state/ledger edits, title invention, issue renumbering or window changes.
- Regression covers scope defaults, stale bindings, protected fields, incorrect English scope, historical presentation compatibility, copy-only digest changes, actual CLI dry-run/apply/latest synchronization, replay rejection and I/O rollback. End-to-end results and remaining uncertainties are recorded in `docs/ARCHIVE_AUDIT_2026-10-27.md`.
- Release verified: code `3e8cf51b`, six serial trusted corrections through `70e1b1fa`, all publisher/Pages runs successful, 17 live JSON checks and 78/78 valid English editions. Final protected-data comparison matches exactly the 12 approved CN/EN files; no unrelated publication bytes changed.

## MNT-20261027-01 — Reconcile retained English calendar identities

- October 24 calendar continuation added two verified releases (41 → 43), but the no-English-draft preservation branch reused the old calendar array, rejecting the entire English overlay. Reconcile retained rows against current Canonical identities/order through the existing calendar projection; preserve reviewed copy and remove obsolete identities.
- Missing custom-region translations still fail closed; the two October 24 regions require reviewed locale inbox copy. Calendar editorial instructions now explicitly request patch translations, without blocking valid Chinese publication.
- Regression covers insertion, removal/reordering, retained artwork copy, unchanged stories and unsupported regional labels. Full `npm run check`: 124 files / 938 tests passed, data and locale checks and production build passed. Initial parallel-load run hit an unrelated 5-second workflow-fixture timeout; a clean full rerun passed. Publication/deployment evidence is tracked in the archive audit report.

## MNT-20261023-03 — Target archived media through the existing secondary entry

- Demonstrated invocation gap: a connector could push a secondary request but could not dispatch the existing exact-edition media workflow; the old run was outside GitHub's rerun window.
- Add only a `media_repair` secondary adapter: trusted-main validation of manifest/archive identity and optional existing upcoming record, then dispatch the existing media workflow on main. Reject arbitrary metadata and unsafe request identities. No additional writer, credentials, permissions or schedule.
- Dispatch acceptance is not completion: existing media checks, commit/state acknowledgement and deployment still require verification. Direct workflow dispatch remains the smaller route when available.

## MNT-20261023-02 — Stop immediate replay of incomplete old calendar packets

- Observed October 18 pinned work had 163 unique official URLs: 79 opened, 1 limited and 83 deferred by the 80-request cap. October 20/21/22 also retained explicit budget omissions. Replaying an immutable packet does not fetch these missing details.
- Root cause of immediate replay: calendar retries reused showcase delays anchored to the original publication. For an old edition, those deadlines had already elapsed when a new partial attempt finished. Anchor calendar retries to the last committed partial attempt, retaining existing delay progression, exact page identities, deferred reasons and awaiting-retry state. Legacy retry records use their activation timestamp when available. The global sweep shares eligible calendar turns: never-attempted first, then least-recently attempted due retries, preserving original edition order on ties and non-calendar activation positions. News/showcase timing, in-flight ownership and scheduled invocations are unchanged.
- Regression replays a real October 18 budget-blocked source/page identity with explicit clocks: no immediate reopen, no early retry, exact 30-minute first threshold, fresh 120-minute second threshold, unchanged packet and deferred receipt. A real CLI sweep fixture verifies that an unattempted newer calendar activates before an eligible older retry without completing or discarding the old queue.
- Limitation: cooldown prevents immediate churn and fair calendar activation avoids oldest-first monopolization; neither supplies missing evidence. Existing next-Daily collection rotates its capped remainder; old immutable packets still need authorized editorial verification. Trusted refreshed calendar packets require separate bounded design and are not silently added here. Existing already-open revisions retain their ownership.

## MNT-20261023-01 — Avoid unnecessary startup code and misleading secondary-release receipts

- Status: local implementation; production verification recorded in the secondary-publication report.
- Default reading mode unnecessarily loaded both legacy applications and GSAP. Lazy-load all three application variants under one loading boundary while preserving classic Chinese/English routing and the locale toggle. Production-build default-route JavaScript decreased from 485.05 KB to 297.03 KB (gzip 158.35 KB to 96.00 KB); GSAP remains available on demand rather than being deleted.
- Secondary workflow summaries previously claimed publisher dispatch even when validation failed. Report the actual dispatch step outcome and distinguish accepted dispatch from confirmed publication/deployment.
- Media downloads previously checked only the initial target and buffered the full response before enforcing byte limits. Validate every redirect destination, cap redirects, share a fetch timeout, and cancel oversized bodies during streaming. Re-run the full check after rebasing concurrent media updates before another production push.
- Regression coverage includes all frontend route/language variants, success/failure/skipped dispatch summaries, safe/unsafe redirect chains, missing redirect locations, and declared/streamed oversized responses. No public schema, edition identities, schedules, source priorities, or compatibility pages were removed.

## MNT-20261020-02 — Locale repair silently rebound stale English to corrected facts

- Status: implementation verified locally; release verification pending.
- Evidence: the September 24 English overlay was accepted as a repair after its Canonical game's platforms changed to Steam-only with the same edition/entry IDs, retaining console claims. Repair checked only identity before stamping a new facts digest; the legacy editorial-replay repair path and stale retained presentation also bypassed baseline binding.
- Resolution: require a complete repair draft carrying the existing trusted facts digest, compare it against current Canonical during validation and every build/retry, and preserve the checked binding. Only current-bound retained English may override the reviewed draft. Manual dispatch uses the existing locale inbox; ordinary editorial publication stays unchanged. Operational instructions obtain the digest from current trusted status or the existing generated-index exporter, never model calculation.
- Local verification: 6 focused test files / 40 tests passed, including missing/malformed/stale baselines, copy/media-only compatibility, and the September 24 validator/build/retry CLI reproduction. Rejected builds leave Canonical, English, and index byte hashes unchanged; a freshly reviewed repair preserves Canonical bytes and cannot be overwritten by stale retained console prose. No historical data, registry, dependencies, or schedules changed.

## MNT-20261020-01 — Calendar title clutter and missing store covers

- Calendar names now share one presentation helper across ReadingApp and the classic view: researched Chinese on the first line, a distinct original on the smaller second line, and original-only for unavailable Chinese names or the English view. Only the exact structured provisional suffix is separated; original names, naming status, registry evidence and editorial copy remain intact. This applies to all 1,688 historical calendar occurrences, including 515 provisional occurrences across 189 identities. No automatic translation or blanket provisional-to-English conversion was added.
- Missing Xbox covers came from product pages whose artwork lives in `ProductDetailsHeaderBoxArt`, whose title includes store/platform chrome, and from roundup links that were not followed to exact product pages. The bounded fix recognizes those structures while retaining independent exact-product verification, rejecting unrelated products and wrong editions. One official same-product singular/plural alias is recorded for Warrior Cats; it does not change its Chinese-name status.
- Added 17 official product covers, bringing the current calendar from 27/44 to 44/44. The same 17 records were repaired in the October 19/20 archives. Reopened exact official sources also allowed 106 older occurrences across 19 identities to reuse existing assets. Total: 140 archive occurrences across 20 editions, plus 17 latest-mirror occurrences. Historical gaps remain explicit: 120 occurrences across 34 titles; unsupported or mismatched candidates were not filled.
- Independent invariants confirm all 21 changed Canonical JSON files differ only in calendar media fields, shared facts and editorial copy are unchanged, English overlays/digests are untouched, and latest equals its October 20 archive. All current cover files exist, decode correctly and are below 500 KB. The 17 new artworks were visually inspected. Browser pixel inspection of the local UI was blocked by the cloud browser URL policy; DOM, theme persistence, responsive CSS and build checks do not substitute for that unperformed pixel check.

- Preparation verification: `npm run check` passed 108 test files / 644 tests, 71 archives and English locale validation, typecheck and production build. No remote publication was performed by patch preparation.
- Release integration rebased onto the noon-published `fb2b9df` after its exact-edition deployment acknowledgement. The scheduled continuation had expanded the current calendar to 68 records. Only the 17 approved media-field repairs were reapplied by matching entry and title identity, retaining all new facts and English. The current result is 68/68 verified covers; the 21-file media-only invariant still passes. The separately approved editorial visual refinement shares this release without changing production scheduling.

## MNT-20261019-01 — Missing-packet wakes rejected before collection

- Root cause: October 16–19 editorial tasks sent the documented three-field wake. Both workflow preflight validators additionally required `period:"daily"`; all four runs failed before collection with `invalid Daily wake payload`. Delayed scheduled packet runs subsequently published October 16/17 degraded editions. October 18 fallback correctly refused a packet with no eligible A-level fact; October 19 had no status at investigation time.
- Repair: infer Daily from the already-validated exact branch/edition when `period` is absent; retain explicit mismatched-period rejection. Execute both real inline validators in a regression test using the observed minimal payload and explicit Daily/conflicting PM variants. Document a complete payload example. Do not weaken fallback evidence eligibility or change schedules.
- Verification: full check passed 105 files / 589 tests, data/locales and production build. All four same-window editorial publications then passed trusted checks, yielding 7/5/9/4 Chinese and English stories in issues 67–70. Final Pages 39197480043 succeeded after the unchanged noon gate; all eight Chinese/English archive URLs matched main. A concurrent calendar continuation's English invalidation was repaired through the existing locale-only inbox, preserving Canonical bytes. [Recovery report and publisher receipts](incident-notes/daily-recovery-20261019.md). No direct Canonical or state edits were used.

## MNT-20261015-02 — Official cover titles rejected as mismatches

- Status: resolved.
- Evidence: six exact Nintendo product pages were rejected because platform suffixes remained in their title metadata. HELLDIVERS™ 2 also failed because NFKC expanded the trademark mark before it was removed. PlayStation platform suffixes prevented exact edition matching for Resident Evil 4 Gold Edition.
- Resolution: remove trademark marks before normalization; strip only host-scoped Nintendo/PlayStation platform chrome, preserving sequel and edition identity. Add regression coverage and exact official alternate sources for three games. Fill the October 15 edition's nine missing covers; all 24 calendar records now have verified covers. Latest and same-edition archive remain identical; all non-media fields remain unchanged.
- Verification: full project check passed (105 files / 588 tests), 66 archived editions and locale infrastructure validated, production build succeeded. All nine JPEGs preserve source orientation and are below 125 KB each. No earlier editions or calendar facts were changed.

## MNT-20261015-01 — Calendar labels reject otherwise complete English editions

- Status: resolved for the October 12–15 English failures; broader historical backlog remains recorded separately.
- October 10–15 English-unavailable receipts identify unmapped calendar region/release labels. Add the seven observed dictionary values rather than loosening English validation. October 13 also needs its untranslated presentation labels repaired through the locale inbox.
- Verification: full check passed, 105 files / 585 tests, 66 Canonical archives and locale infrastructure, production build. The new regression runs the English repair builder against all five affected platform release types and both region labels.
- Production: all four recent English repairs, two-name title backfill, October 15 news supplement and October 14 archive-title revision passed trusted publication and Pages. Content deployment baseline: ee275f7dac2c0fc0516fd22a1cb2d2e63d6f7223; Pages run 38694226240 succeeded.
- Audit, secondary request results and outstanding work: [2026-10-15 report](incident-notes/second-publish-20261015.md).

## MNT-20261006-01 — Archive title passes validation but fails after subject normalization

- **Status:** resolved
- **Evidence:** The natural October 6 editorial task wrote wake `441a2a8fd0cf948314cb37ebaf565babcd34ac45`; packet run 37403650225 succeeded. Submission `33945e76eb4c98d5942f349e534ce57007b0b83b` passed validation, then publisher run 37408316012 failed because its short archive title did not contain the complete lead-product identity. Normalization prepended a long Switch 2 bundle name and exceeded the 40-character limit.
- **Resolution:** [PR #209](https://github.com/fallw1nd/daily-game-brief/pull/209), merged as `e776607cb2ffe2668907ac43acb82d70092d16f8`, shares archive subject normalization between submission validation and publication. Confirmed companies can be subjects after the archive prefix; timing-context mentions remain insufficient. Expanded titles fail before construction with an actionable repair error; no names are truncated or invented.
- **Verification:** Final full check passed 105 files / 584 tests; Verify run 37423761898 succeeded. Reviewed repair `8c2c1e347da235758f7bff2855a4c8ee06902ee1` against the unchanged packet `8fccecebaafa283e1724c07b37eb165a21f79d5c` published October 6 NO.57 as `e7a2920090072ee41ba350d7eadc153d41b16edb`, publisher run 37424593575. Body deployment 37424841658 and media deployment 37425039050 both have successful durable receipts. Live archive/latest/manifest and valid English overlay match main `007b9ddcbb3005542b5252bf5fea08752ff1bd12`; seven news stories and 86 inherited calendar items are present. Chinese/English Chrome checks at 320/390/1440px passed with no overflow or script errors. Earlier historical archives are unchanged.
- **Remaining scope:** This closes the demonstrated title-construction failure, not an assurance of future scheduler punctuality. Deferred calendar pages remain queued; 22 media assets remain explicitly unavailable.

## MNT-20261005-01 — Large calendar blocks next-day packet and missing-state recovery aborts

- **Status:** resolved
- **Evidence:** October 5 wake `65525ef853dee440edbed29d539286dc8436e336` did trigger run 37255198618. Collection succeeded, but editorialization failed with “active tracking queue exceeds the editorial input budget”. The illustrated 144-item calendar occupied 111,185 characters before other metadata; reserving the complete baseline again exhausted the news budget. The 11:00 watchdog run 37257602382 then exited 128 in its missing-status `git show | node` command substitution under Bash pipefail, skipping recovery entirely.
- **Resolution:** Store the complete baseline losslessly in existing SHA-pinned baseline-check pages; inline only its count/location/range. Keep news continuation capacity independent from calendar metadata. Restore exact packets with explicit missing/invalid results while retaining hard failures for unreadable state refs; missing state now enters GitHub rebuild.
- **Validation:** [PR #206](https://github.com/fallw1nd/daily-game-brief/pull/206), merged as `6f567e8193a77ce036160ebf1316f25a0fcdb835`, passed 105 files / 582 tests and CI 37270367804. Added next-day integration with 300 illustrated baseline items, complete SHA/page round-trip and surviving news, plus real-Git missing/invalid/immutable packet tests. Real recovery run 37270509185 restored missing state and produced acknowledged packet `3105fd811ed8b3d8d6aa4befe42911b31c211fc1`. Its conservative degraded gate had no eligible A-level story and correctly declined automatic publication. User-authorized formal inbox `11b3c5590166f9deec2b0398d6ae481773633d11` subsequently passed publisher run 37424384263 and published October 5 NO.56 as `84ef03e3356854e726227bfc314a31b01c73dbe3`; deployment run 37424513940 succeeded. Live archive matches main, with five formal stories, valid English and 116 inherited calendar items for October 6–20. The next natural October 6 wake also built its packet successfully in run 37403650225, verifying the original budget failure did not recur.
- **Runtime interpretation:** Publication opened a separate calendar continuation, so current publication/editorial fields reset to pending for that revision. The original publication and successful deployment remain in immutable transition receipts; pending continuation does not mean the formal Daily was never delivered. Calendar continuation completion and full cover availability remain separate open acceptance items.

## MNT-20261004-01 — 日历线索全部延期后没有编辑续接

- **Status:** in_progress
- **Evidence:** 2026-10-04 Daily 的 154 条日历任务完整进入 11 个 pinned pages，但全部页和四个平台的回执为 deferred；Canonical 沿用前日 12 项，第二次编辑执行转去历史英文修复。
- **Root cause:** discovery 没有配套官方详情快照；deferred 只有报告文字，没有 queue 消费者；前端只对跨期 fallback 提示未复核，漏掉直接继承到本期的列表。
- **Resolution:** 采集 bounded 官方详情/Steam US 商品接口并冻结到去重分页，保留请求预算/失败；未完成日历进入现有 editorial_continuation 的 calendar scope，以 page SHA 授权并严格隔离新闻/追踪；全部页与四平台 reviewed 才完成，否则继续重试。前端中英文均显示未完成核验。任务数量、时刻和 Daily 身份不变。
- **Verification (2026-10-05, Asia/Shanghai):** [PR #204](https://github.com/fallw1nd/daily-game-brief/pull/204) 已合并为 `6f4f9e4999a21d8a4e5e6e2d27048497168eab02`；最终完整 check 通过 104 文件 / 580 测试、数据/英文校验和生产构建。原 packet `69cd0deccf8eb488ebdb1d5d67431a7cc74a991f` 的授权修订通过 inbox `b9a66c7001577034668a625d4647a916cbb5ef26` 交稿，GitHub 发布为 `d92979a4fbef688900a93305aea6d4733cda5132`，[Pages run 37218081058](https://github.com/fallw1nd/daily-game-brief/actions/runs/37218081058) 的 durable receipt 为 deployed。
- **Production result:** 10月4日 NO.55 的10月5日至19日日历由12条增至144条，补入132条官方来源支持的平台发售计划。线上 latest/archive 与 main 一致，英文校验有效；15条新闻、追踪、原12项基线、期号/窗口与其他历史归档保持。真实 Chrome 的中英文、明暗主题、320/390/768/1024/1440px 共20组布局及交互检查通过。封面未核实的条目明确标记 unavailable，不用虚构图片掩盖缺失。
- **Runtime follow-up (2026-10-06):** 自然10月6日wake与packet运行37403650225成功；10月5日与6日正式发布后，durable state实际建立了calendar scope续接，未完成页并未丢弃。线上分别保留116项与86项日历，范围按期滚动，旧历史归档未改动。
- **Still open:** 跨平台日期冲突、部分年龄验证页面及官方源覆盖上限仍明确 deferred。真实日历编辑续接完成及下一次无人干预准点交稿尚缺证据；不能以队列已建立代替队列已消费。本次手动补核不能替代 MNT-20260908-02 的持续自然运行验收。证据保存于 `D:/Tool/Codex/artifacts/calendar-fix-20261004/production-verification.json`、`runtime-status.json`、`responsive-results.json`，以及 `D:/Tool/Codex/artifacts/recovery-20261005/production-verification.json`、`status-oct05.json`、`status-oct06.json`、`browser-verification.json`。

本文件是项目长期维护的“问题发现 → 处理 → 验证 → 关闭”账本，不是版本发布日志，也不替代 GitHub Issues / Pull Requests。

项目事实仍以当前 `main`、生产数据、Actions 日志和线上结果为准。PR 描述与专题文档负责解释某次修改，本文件负责保留“为什么需要修改、目前是否真正解决”的连续历史。

## 维护规则

- 发现会持续影响生产可靠性、数据质量、编辑质量、成本、可观测性或维护负担的问题时，先新增或更新本文件中的条目。
- 已解决条目不得删除。状态只能继续演进，并补充最终 PR、commit、Actions run、线上验证或其他关闭证据。
- 同一个根因不得因为多次出现而创建多个重复条目；在原条目追加新的复现证据。
- 修复 PR 必须引用对应 `MNT-YYYYMMDD-NN`，并在合并后回写 `resolution` 与 `verification`。
- 只有满足条目中的关闭条件后才能标记 `resolved`；“代码已写”不等于“生产已验证”。
- 若调查证明原判断不成立，状态改为 `wont_fix` 或 `invalid`，并保留原因。
- 日期均按 `Asia/Shanghai` 记录；固定早晚报窗口仍以计划时间而非 runner 实际启动时间为准。

### 状态

- `open`：问题已确认，尚未进入实施。
- `investigating`：现象已确认，但根因或安全修复边界仍需验证。
- `planned`：方案已明确，尚未实施。
- `in_progress`：已有修复分支 / PR。
- `resolved`：修复已合并且满足关闭条件。
- `wont_fix`：确认存在但决定不处理，并保留理由。
- `invalid`：后续证据证明原问题判断不成立。

### 优先级

- `P0`：可能错期、提前/错误发布、污染历史数据或破坏固定窗口，应优先处理。
- `P1`：会造成漏报、明显延迟、重复生产、持续人工返工或主要质量下降。
- `P2`：不会立即破坏生产，但会误导判断、积累技术债或削弱长期质量。
- `P3`：成本、日志、可观测性和无害冗余优化。

---

## Open / planned issues

### MNT-20260828-01 — period-only 入口按 runner 时刻错算 edition

- **Discovered:** 2026-08-28
- **Priority:** P0
- **Area:** scheduling / SLA / packet collection
- **Status:** resolved
- **Evidence:** `Brief publication SLA watchdog` 的 PM cron 配置为 `35 9 * * *`（北京时间 17:35），但 run [33110883167](https://github.com/fallw1nd/daily-game-brief/actions/runs/33110883167) 实际到 2026-08-28 03:56 左右才启动。workflow 仍正确识别 `period=pm`，但 `scripts/check-brief-sla.mjs` 使用 runner 实际 `new Date()` 调用 `plannedWindow(period, now)`，因此把这次迟到的 2026-08-27 PM 检查算成了尚未到截止时间的 `2026-08-28-pm`。随后产生了错误 incident [#26](https://github.com/fallw1nd/daily-game-brief/issues/26)。`scripts/editorialize.mjs` 的 cutoff guard 阻止了未来期 packet 被提前 finalized，因此生产数据未被污染。2026-08-29 AM 再次暴露同一根因的另一侧：ChatGPT 一次性恢复在固定 10:10 截止前启动 `Final editorial packet` run [33228209388](https://github.com/fallw1nd/daily-game-brief/actions/runs/33228209388)，run 于北京时间约 10:08:48 开始且所有步骤最终成功，但 `workflow_dispatch` 只传 `period=am`，`scripts/collect-news.mjs` 因而按当时的 `latestDueWindow()` 选择最近已到期的 `2026-08-28-am`。持久化日志明确提交了 `chore(automation): persist 2026-08-28-am editorial packet`，而 `automation/packets/2026-08-29-am.json` 始终不存在，导致 2026-08-29 早报在 15 分钟上限后停止。该次恢复没有改动 `main` 或生产数据。
- **Risk:** 任何只传 `period`、再按 runner 实际日期/时刻计算窗口的入口都可能在严重延迟、跨日或截止前抖动时漂移期次。静态 cutoff 校验能阻止部分错误发布，但不能保证 recovery 生成的是请求的 exact edition；结果可能是假成功、错误 state packet、空跑和漏期。
- **Proposed resolution:** schedule 入口继续使用统一 `latestDueWindow(period, now)`，用于吸收 GitHub cron 延迟；manual/recovery `workflow_dispatch` 必须支持并优先使用显式 `edition + period`，且两者必须一致。为兼容尚未更新的现有 period-only recovery prompt，dispatch 仅可锁定 runner 当天同 period 的计划 edition：若距离其 cutoff 不超过五分钟则等待到截止再采集，若更早则显式失败，绝不回退到前一天。新 recovery 契约一律传 exact edition。
- **Close when:** 原跨午夜迟到 cron 回归仍解析为最近已到期 edition；北京时间 2026-08-29 10:08:48 的 period-only AM recovery 锁定 `2026-08-29-am` 并等待截止，不得写 `2026-08-28-am`；显式 edition 在跨日迟到时仍保持原目标；period/edition 不一致和明显过早调用 fail closed；完整 Verify 通过；恢复链至少一次用 exact edition 或安全 legacy fallback 生成正确生产 packet 后再标记 `resolved`。
- **Resolution:** [PR #29](https://github.com/fallw1nd/daily-game-brief/pull/29) / commit [`855f7b7`](https://github.com/fallw1nd/daily-game-brief/commit/855f7b7b335948077f86231724a58a181b4d3885) 先为 schedule/SLA 路径增加统一 `latestDueWindow(period, now)`；2026-08-29 生产复发证明 manual recovery 的 exact-edition 部分并未完成，因此本条重新打开。[PR #40](https://github.com/fallw1nd/daily-game-brief/pull/40) / commit [`3e880a4`](https://github.com/fallw1nd/daily-game-brief/commit/3e880a40cf9ca2482c9880b880abcba840fbdeaa) 补齐 manual/recovery 路径：`workflow_dispatch` 可接收 exact `edition`，新 recovery 契约要求同时传 `period + edition`；旧 period-only 调用只锁定 runner 当天同 period 的计划 edition，截止前五分钟内等待到 cutoff，更早则 fail closed。正常 schedule 仍使用 `latestDueWindow()`。未修改固定 cron、Scheduled Task、生产数据或 schema。
- **Verification:** PR #29 Verify run [33150626972](https://github.com/fallw1nd/daily-game-brief/actions/runs/33150626972) 与 Pages run [33150718591](https://github.com/fallw1nd/daily-game-brief/actions/runs/33150718591) 均成功，但 2026-08-29 run [33228209388](https://github.com/fallw1nd/daily-game-brief/actions/runs/33228209388) 证明原关闭条件只覆盖了迟到 schedule，未覆盖 early manual recovery，因此原 `resolved` 状态撤回。PR #40 Verify run [33235305863](https://github.com/fallw1nd/daily-game-brief/actions/runs/33235305863) 通过完整 `npm run check`；回归直接使用北京时间 2026-08-29 10:08:48，确认 legacy AM recovery 目标为 `2026-08-29-am` 且等待 72 秒，并覆盖显式 edition 跨日迟到、period/edition 不匹配和明显过早调用。合并后 Pages run [33235357282](https://github.com/fallw1nd/daily-game-brief/actions/runs/33235357282) 的 append-only guard、`Check and build` 与 Deploy 全部成功。尚未人为重跑已失败的 2026-08-29 AM 生产恢复，以避免修改当前 state；等待下一次真实 recovery 生成正确 packet 后再满足最后关闭条件。

- **2026-09-19 closeout:** PR #40 的 exact-edition/legacy guard 已长期留在生产；后续 2026-09-13、14、15、18、19 的真实 Daily packet 均由 `automation/editorial/<exact-edition>-daily` 的 `daily-wake` push 生成并确认到同一期 durable state，未再出现 period-only 回退到前一期。既有边界回归、完整 Verify 与真实恢复链关闭条件均已满足。

### MNT-20260828-02 — Pages 下游触发是否存在可消除的重复执行

- **Discovered:** 2026-08-28
- **Priority:** P1
- **Area:** deployment / workflow orchestration
- **Status:** resolved
- **Evidence:** 连续两期生产运行已经给出一致矩阵。2026-08-27 PM 正文提交 [`a0a83ae`](https://github.com/fallw1nd/daily-game-brief/commit/a0a83aebda0e842fa0b54a0764c8136f571d9ec6) 对应 Pages run [33061474829](https://github.com/fallw1nd/daily-game-brief/actions/runs/33061474829)，`event=workflow_dispatch`；随后媒体提交 [`746c36d`](https://github.com/fallw1nd/daily-game-brief/commit/746c36d49587d0bb5589df5c11d838a335a2bf35) 对应 Pages run [33061540376](https://github.com/fallw1nd/daily-game-brief/actions/runs/33061540376)，同样为 `workflow_dispatch`。2026-08-28 AM 正文提交 [`210fa1e`](https://github.com/fallw1nd/daily-game-brief/commit/210fa1e19f2c014b00cd654b7814c24241aafafb) 对应 Pages run [33135543262](https://github.com/fallw1nd/daily-game-brief/actions/runs/33135543262)，媒体提交 [`f761fd5`](https://github.com/fallw1nd/daily-game-brief/commit/f761fd5575f6dadb5f3b0c4667dafd3ff3109da9) 对应 Pages run [33135578470](https://github.com/fallw1nd/daily-game-brief/actions/runs/33135578470)，也均为 `workflow_dispatch`；没有观察到这些 `GITHUB_TOKEN` 机器人提交再产生 `push` 型 Deploy。AM 正文 Deploy 被随后媒体提交的 Deploy 通过 `pages` concurrency 取消，属于新 `main` 提交替代旧提交，不是同一 SHA 的双触发。`Brief publication SLA watchdog` 还在“正文已在仓库但线上未恢复”和“degraded fallback 新写入 main”两条恢复分支显式 dispatch Pages。
- **Risk:** 如果把不同 `main` 写入对应的显式 dispatch 误判为重复并删除，workflow-token 写入将可能不再部署；如果以后同一写入路径真的新增第二个 Pages 请求，又会产生无意义 Actions 与 cancel noise。
- **Proposed resolution:** 保留现有三类必要路径：外部/人工 `main` push 由 `deploy.yml` 的 `push` 触发；publisher 与 media 的 workflow-token 写入分别在各自成功写入后显式 dispatch；workflow retry 与 SLA deployment recovery 保留显式重部署能力。新增静态契约测试锁定每条路径的触发数量和条件，后续若要移除 dispatch 必须先改变写入凭据或部署编排并同步测试。
- **Close when:** 触发矩阵与测试覆盖正常 publisher、media、workflow retry、SLA deployment recovery；每次有效 `main` 变化只有一个必要的 Pages 发布链，且 workflow-token push 情况仍能部署。
- **Resolution:** [PR #31](https://github.com/fallw1nd/daily-game-brief/pull/31) / commit [`dd8bd6b`](https://github.com/fallw1nd/daily-game-brief/commit/dd8bd6bcf5926edb1d28a71178a2c3c0fececae3) 确认不存在可安全删除的同一写入重复 dispatch，并新增 `scripts/workflow-deployment.test.mjs` 锁定外部 `main` push、publisher/幂等 retry、media 与 SLA recovery 的部署触发契约。保留 workflow-token 写入后的显式 Pages dispatch；未修改生产 workflow、Scheduled Task、固定窗口或生产数据。
- **Verification:** PR #31 最终 Verify run [33158003944](https://github.com/fallw1nd/daily-game-brief/actions/runs/33158003944) 通过完整 `npm run check`；两期生产矩阵确认 publisher/media 的 workflow-token 写入各自通过单一显式 dispatch 部署，没有同 SHA 的 `push` 双触发。合并后 commit `dd8bd6b` 作为外部 `main` push 自动触发 Pages run [33158067630](https://github.com/fallw1nd/daily-game-brief/actions/runs/33158067630)，完整 `Check and build` 与 `Deploy` 成功，证明两类触发职责均可工作，关闭该条目。

### MNT-20260828-03 — Scheduled Task 缺 packet 时的 preflight 仍可前置

- **Discovered:** 2026-08-28
- **Priority:** P1
- **Area:** ChatGPT Scheduled / packet recovery latency
- **Status:** resolved
- **Evidence:** 2026-08-28 AM 固定截止为 10:10，但正常 GitHub packet schedule 没有及时提供 packet；ChatGPT 独立恢复最终触发 `Final editorial packet` run [33135297994](https://github.com/fallw1nd/daily-game-brief/actions/runs/33135297994)，该 run 在约 10:14:21 开始，约 10:14:32 已把 packet 写入 `automation/state`。collector 本身只需数秒，主要延迟发生在 Scheduled Task 先读取其他状态再判断是否需要 recovery 的阶段。
- **Risk:** GitHub schedule 缺失时会无意义地增加几分钟开刊延迟，同时消耗更多 ChatGPT 读取/判断步骤。
- **Proposed resolution:** 将 Scheduled Task 输入阶段拆成极速 preflight：先检查 exact packet 是否存在且合法，再检查 matching collector 是否 queued/in_progress；两者都没有时立即执行已有 edition-scoped one-shot recovery。packet 可用后才读取 manifest/latest/title registry 和完整编辑输入。保持 15 分钟总上限、race guard 与固定窗口不变。
- **Close when:** 契约文档更新；模拟 packet missing + no active run 时 recovery 在最小读取集合后立即触发；packet present / run active 两条路径不产生重复 collector；生产下一次缺 packet 时记录恢复启动延迟。
- **Resolution:** [PR #33](https://github.com/fallw1nd/daily-game-brief/pull/33) / commit [`f121e74`](https://github.com/fallw1nd/daily-game-brief/commit/f121e743deeaadcbe315df12c3d2750eb37edb03) 将 `docs/SCHEDULED_TASK_PROMPT.md` 改为 packet-first preflight，并新增 `scripts/scheduled-task-contract.test.mjs` 锁定 packet present、active collector 与 missing packet recovery 三条路径。随后直接更新现有早报 Scheduled Task `6a86ccc265fc8191a6c72a6bab1cdcea` 与晚报 Scheduled Task `6a86cce353708191be251b6cf545fcc9` 的 prompt：第一阶段只读 exact packet；仅在 packet 缺失/非法时检查 matching collector；packet 可用后才加载 AGENTS / contract / manifest / latest / title registry。未改变任务数量、启用状态、Asia/Shanghai 时区、10:10/17:00 执行时间、固定窗口或生产数据。
- **Verification:** PR #33 Verify run [33159527832](https://github.com/fallw1nd/daily-game-brief/actions/runs/33159527832) 通过完整 `npm run check`；合并后 Pages run [33159595929](https://github.com/fallw1nd/daily-game-brief/actions/runs/33159595929) 成功。Scheduled 配置回读确认早报仍为 `DTSTART;TZID=Asia/Shanghai:20260821T101000`、晚报仍为 `DTSTART;TZID=Asia/Shanghai:20260821T170000`，两者均 `exact_schedule` 且 `is_enabled=true`。静态契约已满足前置读取与不重复触发条件；仍需等待下一次真实 packet missing 生产事件记录 recovery 启动延迟后才能按 Close when 标记 `resolved`。

- **2026-09-19 closeout:** 真实缺包路径已经获得生产证据：2026-09-13 wake run 34732802472 于北京时间约10:20触发并在约1分钟内写出 exact packet，2026-09-14/15/18/19 同类路径重复成功；packet-present/active-run 防重复契约仍由现有回归覆盖。关闭条件满足。

### MNT-20260828-04 — 新作品首次出现时中文名解析仍依赖编辑层临时查询

- **Discovered:** 2026-08-28
- **Priority:** P1
- **Area:** title resolution / editorial input
- **Status:** resolved
- **Evidence:** 2026-08-28 AM 初始 editorial decision 将 `Gravhounds`、`Militsioner`、`Whisper of the House`、`FOUNTAINS`、`FINAL FANTASY VII EVER CRISIS` 等多项保持为 `unavailable`；随后 PR [#27](https://github.com/fallw1nd/daily-game-brief/pull/27) 才补入《重力猎犬》《警目如炬》《呓语小镇》《永泉传说》《最终幻想7：永恒危机》等已确认名称。现有 registry 能稳定复用“已经知道的名称”，但首次遇到的新 title 仍可能漏掉已有官方简中名。
- **Risk:** 新作第一次进入日报时更容易以英文名发布，之后再 backfill，形成不必要的人工返工与 revision。
- **Proposed resolution:** 在 packet 前加入受限 `titleHints` 阶段：registry miss 时只查询作品名，优先官方简中发行商/平台/商店页；返回候选中文名、status 和证据 URL，不允许借此加入任何事件事实、时间、平台或新候选。ChatGPT 仍负责最终采用 `official_simplified` / `common_translation` / `unavailable`。
- **Close when:** 新 title 的 hint 有明确 schema 与来源边界；registry hit 不重复查询；至少用本期上述已知案例回归，能够在不扩展事件证据的情况下命中官方名；不存在机器直译自动入库路径。
- **Resolution:** [PR #35](https://github.com/fallw1nd/daily-game-brief/pull/35) / commit [`f859315`](https://github.com/fallw1nd/daily-game-brief/commit/f859315491d9420496d4988575db690ef9394b49) 已在 `Final editorial packet` 的 evidence → editorialize 之间加入受限 title-only hint 阶段。只对 registry miss 搜索，复用既有 DeepSeek Responses/Web Search 作为候选来源页发现器；每个接受的页面由代码打开并要求候选中文名逐字出现在正文中，`common_translation` 至少需要两个不同 hostname。输出仅以紧凑 naming evidence 加入 `editorialInput.titleHints`，不自动写入 registry，`suggestedStatus` 只供编辑判断，ChatGPT 仍决定 `official_simplified` / `common_translation` / `unavailable`。hint 来源不得补充事件事实、时间、平台、发行信息、source classification、tracking 或新候选。保持 finalized packet schema v3、editorialInput schema v2 与既有输入预算；未修改 Scheduled Task、固定窗口或 `public/data`。
- **Verification:** PR #35 最终 Verify run [33161253861](https://github.com/fallw1nd/daily-game-brief/actions/runs/33161253861) 通过完整 `npm run check`。回归覆盖上述五个 2026-08-28 已知名称、registry hit 不重复搜索、未知英文标题才进入 hint、候选中文名必须在已打开页面逐字命中、`common_translation` 双独立 host、拒绝 machine_translation/无证据候选、命中名称可见摘录，以及带可选 `titleHints` 的 finalized packet 仍通过现有 preflight validator。合并后 Pages run [33161354443](https://github.com/fallw1nd/daily-game-brief/actions/runs/33161354443) 成功。尚未人为重跑已发布的 2026-08-28 PM collector，以避免为测试覆盖当前 `automation/state`；等待下一次正常生产出现 registry miss 后观察真实 hint 产出与编辑采用结果，再决定是否满足关闭条件。

- **2026-09-19 closeout:** 后续持久译名系统已覆盖并强化本条 titleHints 目标。`Well Dweller` 于2026-09-18通过两个独立媒体页面逐字核验为“黯井微光”，带原文摘录与核验时间写入译名注册表，并在2026-09-19正式 Canonical 日历中采用；registry hit 复用、失败不自动机翻/入库等边界继续受测试保护。关闭条件满足。

### MNT-20260828-05 — title backfill 后自动生成图片 alt 可能保留旧英文标题

- **Discovered:** 2026-08-28
- **Priority:** P2
- **Area:** media metadata / accessibility / localization
- **Status:** resolved
- **Evidence:** 当前 `2026-08-28-am` 的 `gravhounds` 条目已经改为 `title_zh_cn: "重力猎犬"`、headline 也已经是《重力猎犬》，但同一 verified image 的 `alt` 仍为 `Gravhounds：《Gravhounds》公布……相关配图`。这是 title 修订后媒体元数据没有同步更新的直接实例。
- **Risk:** 图片加载失败文本、屏幕阅读器文本与正文语言不一致，也违反仓库“meaningful Chinese alt”的媒体契约精神。
- **Proposed resolution:** 对系统自动生成的模板型 alt 建立可识别格式或 provenance；title/headline backfill 时同步重建这类 alt。人工撰写或具有额外视觉描述的信息不得被机械覆盖。
- **Close when:** 本期已确认 stale alt 被修正；测试区分 auto-generated 与 manual alt；未来 title backfill 后不存在旧英文主体残留的自动 alt。
- **Resolution:** [PR #37](https://github.com/fallw1nd/daily-game-brief/pull/37) / commit [`2e04cc4`](https://github.com/fallw1nd/daily-game-brief/commit/2e04cc4bde91830966697879a0834460475e690c) 已实现后续防复发路径：新增 `scripts/lib/media-alt.mjs` 识别当前系统生成的 editorial alt 模板，并在 `titles:backfill` 完成 title/headline/summary 本地化后同步刷新。只有现有 `kind: "editorial"` alt 经既有标题本地化后精确等于当前自动模板时才重建；人工或来源自带的视觉描述、cover alt 均不覆盖。未修改 Scheduled Task、固定窗口、schema、title/fact/time status 或历史生产数据。
- **Verification:** PR #37 最终 Verify run [33163086458](https://github.com/fallw1nd/daily-game-brief/actions/runs/33163086458) 通过完整检查；回归覆盖真实 `Gravhounds`、`FOUNTAINS` / `Shattered Shape` stale 模板，并验证 manual editorial alt 与 cover alt 保持不变。合并后 Pages run [33163142898](https://github.com/fallw1nd/daily-game-brief/actions/runs/33163142898) 成功。实施过程中曾尝试直接修正 `2026-08-28-am` 历史 JSON，但 diff review 发现同时带入一处无关 cover sourceUrl 变化，因此该数据改动在合并前整体撤销，最终 PR 不包含任何 `public/data` 变更。已发布的已知 stale alt 因而仍未满足本条 `Close when`，本条保持 `in_progress`，后续须通过可独立验证的安全数据路径修正后才能关闭。

- **2026-09-19 closeout:** 已授权修复历史已知实例。本分支仅修改 `2026-08-28-am` 两个模板型 editorial alt：`Gravhounds`→“重力猎犬”、`FOUNTAINS`→“永泉传说”，不触碰图片来源、事实、标题、期号或窗口；防复发逻辑仍沿用 PR #37。合并并通过完整检查/Pages 后即可标记 resolved。

- **2026-09-19 final verification:** PR #135 已合并为 `92f02f619ece88357acc14fcc8f7333aa62ecc9a`，Verify #736 完整通过（83/83 test files、419/419 tests、40期数据/locale、production build）；随后 Pages run 35446346218 成功。`2026-08-28-am` 已确认不再含 `Gravhounds：《Gravhounds》` 或 `FOUNTAINS：《FOUNTAINS》` 的旧模板 alt，而分别使用“重力猎犬”“永泉传说”；PR #37 的自动模板识别继续防复发。本条 Close when 已满足。

### MNT-20260828-06 — `localizeRegisteredTitles()` 全局字符串替换存在误伤风险

- **Discovered:** 2026-08-28
- **Priority:** P2
- **Area:** title localization / text transformation
- **Status:** resolved.
- **Evidence:** 原实现对任意文本全局执行 `localized.split(english).join(chinese)`，普通词可误替换、无词边界会命中子串或续作前缀；真实扫描48期归档的1018条文案后，重复运行仍改变7个字段，因为 `Crescent Tower: RISING`、`BALL x PIT`、`B.L.U.E. NOVA` 都是其中文译名中的英文部分。
- **Risk:** silent text corruption；越大的 title registry 风险越高，而且可能波及历史 backfill。
- **Proposed resolution:** 优先改为每条 entry 的结构化 `mentionedTitles` / 受限 alias 集，只替换该条已知出现的作品；若暂不改 schema，至少增加语境边界、书名号/明确 title mention 检查和高风险短词 deny/explicit opt-in。
- **Close when:** 加入普通词冲突测试；不会把非作品语境的 `Control` 等普通词替换；已确认多作品摘要（例如 FOUNTAINS + DLC）仍能正确本地化。
- **Resolution:** 全部本地化路径使用单轮最长别名扫描，Latin字母/数字/组合音标边界保护子串和续作后缀，中文紧邻仍可匹配；普通单词只在明确书名号或结构化主体上下文启用。未知数字/罗马数字续作、副标题和同alias多译名保守不替换；译名中已有完整英文别名时跳过，保证幂等。未修改历史文件或公开schema。
- **Verification:** 指定 Vitest 命令通过：3个测试文件、26项测试。新增私有注册表边界/歧义测试、生产注册表译名幂等测试、headline主体与未知 `Diablo VI` 续作/副标题测试，以及含主标题/DLC的媒体alt回归；未运行 backfill，未修改历史文件。

- **2026-09-30 closeout:** [PR #178](https://github.com/fallw1nd/daily-game-brief/pull/178) merged as `d54ce4045ab3758ee6c3e02df3c0c13d54688d57`. Independent focused verification passed 26 tests; complete `npm run check` passed 97 files / 534 tests, 48 Canonical archives, locale validation and build. Read-only replay of the same 1,018 fields across 48 archives found 7 further changes with the old algorithm, 0 with the revised algorithm, and 0 second-pass changes. [Verify 36664651137](https://github.com/fallw1nd/daily-game-brief/actions/runs/36664651137) and [Pages 36664826008](https://github.com/fallw1nd/daily-game-brief/actions/runs/36664826008) both succeeded. No public data, historical copy, schema, registry, issue/window or Scheduled Task configuration changed; backfill was not executed. Existing malformed historical copy remains subject to explicit revision authorization. The stated prevention and regression close criteria are satisfied.

### MNT-20260828-07 — Evidence 日志中的 `ready` 与实际可发布条件语义不一致

- **Discovered:** 2026-08-28
- **Priority:** P2
- **Area:** evidence / observability
- **Status:** open
- **Evidence:** 2026-08-28 AM collector run [33135297994](https://github.com/fallw1nd/daily-game-brief/actions/runs/33135297994) 输出 `Evidence packages: 30; ready=0; limited pages=1`，但同一 packet 中存在多个已打开官方一手来源并最终合法发布为 `fact_status: official` 的事件。代码里的 `ready` 实际只统计 `primary-plus-independent`；而 editorial contract 对 `official` 只要求已打开 primary，只有 `multi_source_verified` 才要求两个独立来源。
- **Risk:** 运维与编辑层会被 `ready=0` 误导为“全部证据不足”，降低日志可解释性。
- **Proposed resolution:** 不改变事实验证门槛，只重命名/拆分指标，例如 `primarySufficient`、`primaryPlusIndependent`、`twoIndependentMedia`、`insufficient`，summary 使用 `publishable` 或明确列出每类数量。
- **Close when:** 日志字段与 editorial contract 一一对应；官方单一一手来源不会再显示为笼统的 not-ready；测试锁定各 readiness 分类。
- **Resolution:** pending.
- **Verification:** pending.

### MNT-20260828-08 — 漏报 coverage audit 过度依赖同样可能迟到的 SLA cron

- **Discovered:** 2026-08-28
- **Priority:** P2
- **Area:** coverage audit / publication QA
- **Status:** planned
- **Evidence:** 当前主要的 `audit-news-coverage.mjs` 执行点位于 `Brief publication SLA watchdog`；MNT-20260828-01 已证明该 schedule 可能出现数小时甚至跨日延迟。正常 publisher 成功时缺少一个立即、只读的漏报审计闭环。
- **Risk:** 内容已经正常发布时，仍可能因为 watchdog 迟到而无法及时发现高置信 A 级候选遗漏；SLA 健康与编辑覆盖质量被耦合到同一个不精确 cron。
- **Proposed resolution:** 在正常 publication 成功后增加只读 coverage audit，生成 artifact / step summary，不在第一阶段阻塞发布。SLA 保留独立恢复审计。积累真实 omission 数据后再决定是否将某些条件升级为阻塞。
- **Close when:** 正常 publisher 每期都生成可追溯 coverage audit；不重复修改 archive；SLA 迟到不影响当期漏报数据可见性；至少观察若干期后确认 false positive 可接受。
- **Resolution:** pending.
- **Verification:** pending.

### MNT-20260828-09 — DeepSeek fallback 缺少真实调用量与结果级可观测性

- **Discovered:** 2026-08-28
- **Priority:** P3
- **Area:** media / paid fallback observability
- **Status:** open
- **Evidence:** 当前 media audit 能记录 `webSearchEnabled` 与 `webSearchProvider: "deepseek"`，控制台也能显示 provider enabled；但不能直接区分“配置了 key 但 0 次调用”和“实际调用 N 次、返回 M 个候选、接受 K 个”。此前 key wiring 验证因为当期没有 unresolved media，只证明 secret 注入和 enabled code path，没有发生真实 `web_search` 请求。
- **Risk:** 难以判断付费 fallback 的实际使用频率、失败率、价值和成本，也不利于排查“为何仍 unavailable”。
- **Proposed resolution:** audit 增加 `webSearchCalls`、`webSearchErrors`、`candidatePagesReturned`、`candidatePagesOpened`、`acceptedFromWebSearch` 等不含敏感信息的计数；按 edition 汇总并在 step summary 输出。
- **Close when:** 0-call 与真实调用可以从 audit 明确区分；错误不会打印 secret；一次受控测试或真实 unresolved item 验证计数正确。
- **Resolution:** pending.
- **Verification:** pending.

### MNT-20260828-10 — 定时 media recovery 在无缺图时仍执行完整重流程

- **Discovered:** 2026-08-28
- **Priority:** P3
- **Area:** media / Actions efficiency
- **Status:** planned
- **Evidence:** `media-enrichment.yml` 的 schedule 作为 10:35/17:25 恢复检查保留；当前 workflow 在确定是否真的需要 enrichment 前仍要 checkout、setup Node、`npm ci`，随后再进入 enrich/check。对于当期已经全部 verified 的恢复 run，这些工作大多是 no-op 成本。
- **Risk:** 每天固定增加无效 runner 时间与日志噪音；随着 `npm run check` 变重，恢复任务成本继续上升。
- **Proposed resolution:** 在安装依赖和完整 media pipeline 前加入零/低依赖 JSON preflight，仅判断目标 edition 是否存在 `image_status/cover_status != verified` 或其他明确待恢复状态。无待处理项的 scheduled run 直接成功退出；显式 workflow_dispatch 可保留强制完整审计选项。
- **Close when:** 已全 verified edition 的 schedule 可在轻量 preflight 后退出；真正缺图时仍进入完整校验与发布；workflow_dispatch 行为明确且有测试。
- **Resolution:** pending.
- **Verification:** pending.

### MNT-20260829-01 — verified 边界分钟丢失秒级精度

- **Discovered:** 2026-08-29
- **Priority:** P0
- **Area:** editorial handoff / time validation / fixed windows
- **Status:** resolved
- **Evidence:** 2026-08-29 AM 补发的 publisher run [33236844373](https://github.com/fallw1nd/daily-game-brief/actions/runs/33236844373) 在构建后被 `validate:data` 拒绝，报 `2026-08-29-am-releases-2: verified event time falls outside the fixed window`。该事件选中来源的原始 `publishedAt` 为 `2026-08-28T09:00:11Z`，即北京时间 17:00:11，实际满足 AM 窗口 `(前一日17:00, 当日10:10]`；但 editorial/public `beijingTime` 仅保留到分钟，序列化为 `2026-08-28 17:00` 后被验证器按 17:00:00 处理，错误落在排除边界。最终补发只能暂时降级为 `time_unverified` 才完成发布。
- **Risk:** exclusive start 后首 59 秒的合法事件会被误拒；如果粗暴放行整个边界分钟，则又会错误接纳 exact-start 事件以及 inclusive end 后 1–59 秒的越界事件，直接破坏固定窗口。
- **Proposed resolution:** 保持 `beijingTime` 分钟级展示兼容；对 `verified` 且位于 start/end 边界分钟的决策，只从该条实际选中的 opened source `publishedAt` 自动导出唯一秒级证据，并由 publisher 持久化为可选 `timeEvidenceAt`。提交验证和最终数据验证用精确 instant 约束 `(windowStart, windowEnd]`；只有分钟精度或存在多义性的边界证据不得标 `verified`，继续使用 `time_unverified`。
- **Close when:** 回归覆盖 AM/PM exclusive start、inclusive end、真实 17:00:11 事故、minute-only 边界与 `time_unverified`；完整 Verify 与合并后 Pages 成功；不改固定窗口、期号、历史 archive 或既有时间状态。
- **Resolution:** [PR #43](https://github.com/fallw1nd/daily-game-brief/pull/43) / commit [`47d8411`](https://github.com/fallw1nd/daily-game-brief/commit/47d841169c6d099c6dadf73a223a7d3eb2e3a64f) 已新增受信任的 `timeEvidenceAt` 边界证据路径：`beijingTime` 继续只承担分钟级展示；边界分钟的 `verified` 决策由代码从实际选中的 opened source 自动导出唯一秒级 `publishedAt`，publisher 持久化 exact evidence，提交校验、最终数据校验与前端 window helper 均按 `(windowStart, windowEnd]` 精确判定。分钟级或多义边界证据 fail closed，可安全保留 `time_unverified`。未修改固定 10:10/17:00 窗口、期号、历史 archive、Scheduled Task 或生产数据。
- **Verification:** PR #43 最终 head `4d2c5aa` 的 Verify run [33241793194](https://github.com/fallw1nd/daily-game-brief/actions/runs/33241793194) 通过完整 `npm run check`。回归覆盖真实事故 `2026-08-28T09:00:11Z`、AM/PM exclusive start、PM inclusive end、minute-only 边界 fail closed、`time_unverified` fallback，以及消费端 `isEntryInsideEditionWindow()` 对 exact evidence 的一致处理。合并后 Pages run [33241850641](https://github.com/fallw1nd/daily-game-brief/actions/runs/33241850641) 的 append-only guard、`Check and build`、Upload artifact 与 Deploy 全部成功；关闭条件满足。

### MNT-20260829-02 — 海外事件源未回查中国游戏官方简中术语

- **Discovered:** 2026-08-29
- **Priority:** P1
- **Area:** editorial localization / mainland Chinese terminology
- **Status:** resolved
- **Evidence:** 当前 `2026-08-29-am` 的《绝区零》3.2 条目虽然游戏名已是 `official_simplified`，正文却沿用海外二手来源写成版本名 `Their Secret Histories`、职业 `Armorer/装甲师`、角色 `Claret/Roxy`；中国大陆官方简中命名应为版本“她与她的隐秘往事”、职业“锋御”、角色“克拉蕾/洛克茜”。说明现有规则只约束游戏标题，没有约束中国游戏的版本名、职业/角色等可见术语。
- **Risk:** 面向中国大陆读者的简报会出现官方已有中文名却仍使用英文或海外直译的情况，造成事实表达不专业、搜索与读者认知不一致，并持续产生人工纠错。
- **Proposed resolution:** 对拥有中国大陆官方简中渠道的游戏，正文可见专名优先采用大陆官方简中命名；当 finalized packet 来自海外/外语来源时，仅允许增加受限 terminology-only 核验来统一版本副标题、角色/代理人、职业、模式与机制名，不得借此新增或改变事件事实、时间、平台、发行主张、来源分类、tracking 或候选。当前《绝区零》条目以 revision 方式只修正文案、alt 与相关说明，不改期号、窗口、fact/time status 或事件来源。
- **Close when:** `2026-08-29-am` archive 与 latest 同步使用“她与她的隐秘往事”“锋御”“克拉蕾”“洛克茜”；Scheduled/editorial contract 与数据规范明确 mainland terminology-only 边界并有回归测试；完整 Verify 与合并后 Pages 成功，且无无关生产数据变化。
- **Resolution:** [PR #45](https://github.com/fallw1nd/daily-game-brief/pull/45) / commit [`bb67102`](https://github.com/fallw1nd/daily-game-brief/commit/bb6710203b9178598a304f05226c78119c81f1a8) 已将 `2026-08-29-am` 正文与 upcoming 中《绝区零》3.2 的可见术语统一为中国大陆官方简中命名：版本“她与她的隐秘往事”、职业“锋御”、角色“克拉蕾/洛克茜”，并同步修正图片 alt 与 sourceReport 说明。与此同时在 `AGENTS.md`、`docs/DATA_PIPELINE.md`、`docs/SCHEDULED_TASK_PROMPT.md` 建立 mainland terminology-only 规则：海外/外语事件源可额外查中国大陆官方简中来源来统一版本副标题、角色/代理人、职业、模式和机制等专名，但不得据此新增事件事实、时间、平台、发行主张、来源分类、tracking 或候选。未修改期号、固定窗口、fact/time status、事件来源分类、manifest、schema 或 Scheduled Task 配置。
- **Verification:** PR #45 Verify run [33242651626](https://github.com/fallw1nd/daily-game-brief/actions/runs/33242651626) 通过完整 `npm run check`；PR diff 仅包含两份同版生产 JSON、三份规则/契约文档、契约测试与本维护账本，archive/latest 的《绝区零》修订保持一致。合并后 Pages run [33242690995](https://github.com/fallw1nd/daily-game-brief/actions/runs/33242690995) 的 append-only guard、`Check and build`、Upload artifact 与 Deploy 全部成功。中国大陆官方《绝区零》3.2 前瞻明确使用版本名“她与她的隐秘往事”和角色名“克拉蕾/洛克茜”；本次编辑纠错同时采用官方简中职业名“锋御”。关闭条件满足。

---

## Resolved baseline from recent changes

以下不是完整 changelog，而是建立本账本时对最近关键维护工作的基线索引。后续新发现的问题从上面的 `MNT-*` 条目持续维护，不再只依赖 PR 描述回忆历史。

| Area | Result | Evidence | Status |
| --- | --- | --- | --- |
| 自动媒体发布 | verified media 从审核 PR 改为通过完整检查后自动写入 `main` | [PR #15](https://github.com/fallw1nd/daily-game-brief/pull/15), `docs/MEDIA_PIPELINE.md` | resolved |
| Scheduled 决策层隔离 | 固定窗口结束后生成 finalized packet，ChatGPT 只做结构化编辑决策 | [PR #16](https://github.com/fallw1nd/daily-game-brief/pull/16), `docs/AUTOMATION_ARCHITECTURE.md` | resolved |
| 独立 packet 恢复与 race guard | Scheduled Task 可在 GitHub packet 缺失时使用 edition-scoped one-shot trigger，并避免与 active collector 重复 | [PR #17](https://github.com/fallw1nd/daily-game-brief/pull/17), [PR #18](https://github.com/fallw1nd/daily-game-brief/pull/18), `docs/SCHEDULED_TASK_PROMPT.md` | resolved |
| 媒体 subject fallback | 新闻图从 exact-event 扩展到同主体可追溯图片，同题 secondary cover/story image 可自动接受 | [PR #19](https://github.com/fallw1nd/daily-game-brief/pull/19), [PR #20](https://github.com/fallw1nd/daily-game-brief/pull/20), [PR #21](https://github.com/fallw1nd/daily-game-brief/pull/21) | resolved |
| DeepSeek 媒体搜索 | Brave 最终 fallback 替换为 DeepSeek source-page discovery，模型不直接判定图片 | [PR #22](https://github.com/fallw1nd/daily-game-brief/pull/22), `docs/MEDIA_PIPELINE.md` | resolved |
| 中文名 registry / backfill | 增加可复用中文名登记、官方/常用译名回退与历史补齐 | [PR #23](https://github.com/fallw1nd/daily-game-brief/pull/23), `docs/DATA_PIPELINE.md` | resolved |
| 可见标题中文化 | 已解析中文名同步用于 headline/archiveTitle，并持续补齐当期名称 | [PR #24](https://github.com/fallw1nd/daily-game-brief/pull/24), [PR #27](https://github.com/fallw1nd/daily-game-brief/pull/27) | resolved; follow-ups tracked by MNT-20260828-04/05/06 |
| packet / publication recovery hardening | 完整 packet 校验、当前 main 重建重试、一次幂等 workflow retry、SLA deployment recovery | [PR #25](https://github.com/fallw1nd/daily-game-brief/pull/25), `docs/AUTOMATION_ARCHITECTURE.md` | resolved; delayed-cron follow-up tracked by MNT-20260828-01 |

## Entry template

新增问题时复制下面模板，并保持 ID 单调追加：

```md
### MNT-YYYYMMDD-NN — concise problem title

- **Discovered:** YYYY-MM-DD
- **Priority:** P0 / P1 / P2 / P3
- **Area:** ...
- **Status:** open / investigating / planned / in_progress / resolved / wont_fix / invalid
- **Evidence:** reproducible production/log/code evidence and links.
- **Risk:** what can go wrong if left unchanged.
- **Proposed resolution:** bounded fix; do not silently widen project responsibilities.
- **Close when:** objective verification / exit criteria.
- **Resolution:** PR / commit / design decision after implementation.
- **Verification:** tests, Actions run, production edition, online result.
```

## MNT-20260829-03 — 晚报误认延迟早报 collector 并在单次失败后自停

- **Discovered:** 2026-08-29
- **Priority:** P1
- **Area:** Scheduled task / packet recovery / Actions concurrency / task lifecycle
- **Status:** resolved
- **Evidence:** 2026-08-29 晚报等待 `automation/packets/2026-08-29-pm.json` 15 分钟后停止，并把原晚报 Scheduled Task 暂停。其认定为“matching collector”的 `Final editorial packet` run [33244366704](https://github.com/fallw1nd/daily-game-brief/actions/runs/33244366704) 实际是严重延迟执行的 AM cron：日志明确按 `10 2 * * *` 选择 `period=am`，最终持久化 `2026-08-29-am`，不可能生成 PM packet。原 workflow 同时让 AM/PM 共用同一个 `news-discovery-state` concurrency group，延迟的相反时段 run 也存在互相取消风险。
- **Risk:** Scheduled Task 若按实际启动时间或“接近当前截止时间”把相反时段的延迟 run 当作 matching，会错误抑制 exact-edition recovery，造成当期 packet 永久缺失；而单次失败后自停长期任务会把一次事故扩大成后续每日持续漏跑。
- **Root cause:** matching collector 缺少可在 job 启动前验证的目标 period/edition 身份，ChatGPT preflight 约束也未明确禁止用 `created_at` / `run_started_at` / 当前时钟推断 period；同时任务生命周期契约没有禁止单次故障修改长期 Scheduled Task 的 enabled 状态。Actions 侧 AM/PM 还共享同一个 concurrency group。
- **Resolution:** [PR #47](https://github.com/fallw1nd/daily-game-brief/pull/47) / commit [`deee843`](https://github.com/fallw1nd/daily-game-brief/commit/deee84349004c804d58df5f2a9318abfb2937f7a) 为 `Final editorial packet` 增加目标 period/edition 可见的 run name，并把 collector concurrency 按 AM/PM 隔离；`docs/SCHEDULED_TASK_PROMPT.md` 规定只有目标 period/edition 被明确证明时才算 matching，禁止按实际运行时间猜测，无法证明或相反时段的 run 必须视为 non-matching 并允许 exact-edition recovery；同时明确任何单期 packet/recovery/validation/publication 故障都不得 disable、pause、改名或改时间两个长期 Scheduled Task。两个实际 ChatGPT 任务提示词已同步该规则，原晚报任务 `6a86cce353708191be251b6cf545fcc9` 已恢复启用，仍为每天17:00 Asia/Shanghai，早报任务保持10:10启用，没有新增长期任务。
- **Recovery:** edition-scoped recovery 以 `period=pm` + `edition=2026-08-29-pm` 精确触发 `Final editorial packet` run [33250011711](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250011711)，成功生成 schema v3 的 `automation/packets/2026-08-29-pm.json`；随后按 finalized packet 提交完整编辑决定，trusted publisher run [33250378016](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250378016) 成功发布第18期，主发布 commit [`3c143c2`](https://github.com/fallw1nd/daily-game-brief/commit/3c143c26e729be84dbd3cfa391a48d51288255ca)。媒体流程 run [33250414256](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250414256) 成功，并以 commit [`418f2bb`](https://github.com/fallw1nd/daily-game-brief/commit/418f2bb2935b182fbc7ee7fb5f53226c496da97c) 为3条正文补齐已验证图片。
- **Close when:** matching-run 规则与 AM/PM concurrency 有回归测试；修复 PR Verify 成功；缺失 PM packet 通过 exact-edition 路径恢复且正常 publisher 发布；Pages 部署成功；线上 latest/archive/manifest/search-index 与本期媒体均完成实际 HTTP 验收；两个长期 Scheduled Task 均保持启用；一次性 recovery/verification workflow 和维护工作分支全部清理。
- **Verification:** PR #47 Verify run [33250085760](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250085760) 成功。最终 Pages run [33250441905](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250441905) 成功部署 media commit `418f2bb`。一次性生产验收 run [33250559581](https://github.com/fallw1nd/daily-game-brief/actions/runs/33250559581) 从 GitHub runner 直接请求线上资源，确认 `latest.json`、manifest 末项和 archive 均为 `2026-08-29-pm` / issue 18，latest 与 archive byte-identical，`search-index.json` 含3条本期正文记录，3张本期正文图片均返回 HTTP 200。原 recovery workflow 与 live-verification workflow 均已从 `automation/state` 删除；早报/晚报两个长期 Scheduled Task 均已确认 `is_enabled:true`。关闭条件满足。

---

## MNT-20260830-01 — 跨调度器缺少逐期耐久回执与单一恢复责任

- **Discovered:** 2026-08-30
- **Priority:** P0
- **Area:** scheduling / orchestration / publication identity / observability
- **Status:** resolved
- **Evidence:** 从零审计确认两个外部 ChatGPT Scheduled Tasks 与八个 GitHub schedules 之间只通过 mutable packet path、分支观察和运行日志协作；没有逐期 packet blob、editorial validation、publication commit、deployment result 的共同耐久状态。旧 ChatGPT prompt 还允许自行检查 Actions 并动态创建 one-shot workflow，形成两个恢复 owner。后续契约复核又发现 `editorial.invalid` 不在任务选择集，且 normal Canonical 检查晚于 inbox 提交；前者会把可修复 decision 留给 degraded SLA，后者会在 `automation/state` 落后 `main` 时产生不必要的重复编辑。2026-08-31 上线前复核进一步确认“GitHub schedule 本身”不能作为 12:00 硬发布承诺：`Final editorial packet` AM run [33301136497](https://github.com/fallw1nd/daily-game-brief/actions/runs/33301136497) 对应 10:10 计划点却到北京时间约16:15才启动，PM run [33315900986](https://github.com/fallw1nd/daily-game-brief/actions/runs/33315900986) 对应17:00计划点也到约22:05才启动；因此 Daily 若只依赖 GitHub cron，10:10 packet、11:00 SLA 都可能被同一调度器一起拖延。
- **Risk:** cron 延迟、跨日、重复执行、并发 push、旧分支提交、invalid decision 或部分成功会造成漏期、错期、重复编辑、重复恢复或“内容已提交但下游不知道”的 split-brain；可选英文/媒体失败还可能被误认为 Canonical 发布失败。Daily 额外存在单调度器 liveness 风险：若 10:10 packet 与11:00 SLA 都因 GitHub schedule 严重迟到，现有10:20 ChatGPT handoff 又只能读取 ready packet，则12:00公开发布没有独立唤醒路径。
- **Proposed resolution:** 在 `automation/status/<edition-id>.json` 建立 schema v1 状态机，用 Git blob SHA 绑定 finalized packet，用 submission/main SHA 绑定验证与发布；所有 state 写入使用三次 fetch/rebuild/push；GitHub Actions 独占 packet/degraded recovery；ChatGPT 按最旧顺序消费 `pending`，或依据 durable `validationErrors` 对同一期、同一 packet 的 `invalid` decision 做修复，明确排除 `submitted`/`valid`/`timed_out`；packet preflight 后以 current `main` Canonical 做生成前幂等检查；collector 成功后延迟 dispatch exact-edition SLA，cron 只作冗余唤醒；英文和媒体保持独立非阻塞 lane。Daily 正式切换后再启用一个受限 liveness backstop：10:20 Daily task 若没有 acknowledged ready packet，只能从 current `main` 推导“最新健康 AM/Daily 的直接后继”，在该 edition-scoped editorial branch 写入固定 schema v1 的 `automation/wake/<edition-id>.json` 后立即停止；现有 GitHub packet workflow 只接受 `automation/editorial/*-daily` + wake path，重新校验 branch edition / payload，并用 exact `period=daily + edition` 调用 resolver。wake 只是第二调度器信号，真正 collection、state、SLA、degraded publication、deployment 仍全部归 GitHub Actions。
- **Close when:** 状态机/积压/迟到/重复/错误 SHA/invalid/degraded/locale/media 场景测试通过；完整 `npm run check` 通过；两个现有 ChatGPT task prompt 同步到新 contract 且保持启用；至少一组真实 AM/PM 生产运行写出 packet、editorial、publication、deployment 终态并验证 Pages；Daily 正式切换后至少一次验证正常 packet path，并至少一次受控验证 exact wake → packet acknowledgement → exact SLA 的独立 liveness 路径；首份真实 Daily 在12:00 release gate正确公开，随后至少3期无人干预成功；确认没有第三个长期任务、动态 workflow 或遗留 recovery 分支。
- **Resolution:** `codex/production-reliability-state-machine` 已实现 durable 架构；后续 Scheduled Task Contract 修复补上 invalid same-packet repair、GitHub-owned in-flight lane 隔离与生成前 Canonical 幂等检查。当前 draft [PR #61](https://github.com/fallw1nd/daily-game-brief/pull/61) / `codex/daily-edition-precutover` 在不切换生产的前提下继续把同一耐久编排泛化到 `am | pm | daily`：Daily 使用 `(前日10:10, 当日10:10]` 的证据窗口、`plannedAt=12:00`，保留 Canonical v2 / packet v3 / editorialInput v2 / decision v2 / state v1 / manifest v1；11:00 SLA 能识别“Canonical 已在 main、Pages 正等待12:00 release gate”的合法 staging 状态，正文发布后立即触发 exact-edition media，11:10 作为媒体恢复点。证据30项 package cap 与120k editorial-input budget 都增加可观测 omission telemetry。上线前补强又加入 Daily-only exact wake push trigger，避免把12:00 liveness 完全押在 GitHub cron 上；`AGENTS.md` 已加入 Daily 10:10 cutoff / 12:00 plannedAt / `日报｜` 契约，中英文 UI footer 按 period 动态显示 Daily 或 legacy cadence。precutover 仍保留当前 AM/PM 生产 cron、两个外部 ChatGPT Scheduled Task 和全部历史/public data 不变。
- **Verification:** 状态机、resolver 与 thin-prompt 契约已增加 invalid repair、lane ownership、state/main 不同步、Canonical 检查顺序、Daily exact wake branch/path/payload、以及中英文 Daily footer 回归测试；PR #61 head `96ca426` 的 Verify run [33362994941](https://github.com/fallw1nd/daily-game-brief/actions/runs/33362994941) 完整 `npm run check` 通过：33 个测试文件、209 项测试全部通过，20期 Canonical 数据与20期 locale infrastructure 验证通过，search index 为153条/20期，Vite production build 成功；仅保留既有 `2026-08-26-pm` historical discoveryQueries warning。当前 PR compare 仍无 `public/data` 变更，生产 cron 与两个外部 ChatGPT Scheduled Task 也未修改。Daily 的真实12:00生产发布、正式 task 切换、wake 生产验收和连续无人干预运行证据仍 pending，因此本条保持 `in_progress`，不得标记 resolved。
- **2026-09-01 production follow-up:** Daily 切换后已真实走过 normal editorial、SLA degraded fallback、同版 revision、English degradation 与 locale-only repair。英文“非阻塞”原先只有降级记录而没有后续消费方，导致已发布 Canonical 会让 ChatGPT 直接停止、`editorial-overlay-missing` 永久积压；[PR #89](https://github.com/fallw1nd/daily-game-brief/pull/89) / merge commit `0d11367495b6d407fd9ba433d9b86b01650c5b99` 将 Canonical stable `entryId` 作为 locale repair 身份，引入 `automation/locale/en/<edition>` + `automation/locale-inbox/<edition>.json` 的有界 lane，并继续复用同一个 trusted publisher、Canonical hash guard、Overlay validator、Pages 与 incident 关闭路径。现行 Daily Scheduled Task contract 也改为 Canonical 优先、每次至多消费一个已发布 Daily 英文 backlog，正常 Daily 默认尝试完整 `locales.en`。
- **2026-09-01 legacy locale compatibility:** [PR #90](https://github.com/fallw1nd/daily-game-brief/pull/90) / merge commit `5b0d24e07dcb44a70e56ad50e8fa560a10506b0e` 允许状态机上线前的历史 AM/PM 做 locale-only repair 时跳过不存在的 durable state acknowledgement，但 Daily 缺 state 继续 fail closed，避免为了补英文而伪造历史状态。
- **2026-09-01 English verification:** `2026-08-31-daily` 与 `2026-09-01-daily` 的 durable `localeEn` 已为 `available`；`2026-08-30-am` 也通过 legacy-safe locale-only repair 写入英文 Overlay，最终 main 为 `adb15d4b43359b4a42f0432434dd8d10df2e4be4`，Pages run [33475262351](https://github.com/fallw1nd/daily-game-brief/actions/runs/33475262351) 成功。英文 degradation incidents #59/#66/#86 均已关闭。原先仍开放的 publication-failure incidents #58/#81/#88 经复核后续 trusted publisher runs [33295191227](https://github.com/fallw1nd/daily-game-brief/actions/runs/33295191227)、[33414479274](https://github.com/fallw1nd/daily-game-brief/actions/runs/33414479274)、[33469814246](https://github.com/fallw1nd/daily-game-brief/actions/runs/33469814246) 已成功，于 2026-09-01 手工补充恢复说明并关闭。
- **2026-09-01 remaining observability gap:** `automation/status/2026-08-31-daily.json` 当前顶层 `deployment.status` 仍显示 `failed`，指向后续通用 Pages run，而其 transitions 中存在此前成功部署、且该期之后的英文 locale repair 也已成功。这说明“当前 latest edition”可能被与该 edition Canonical commit 无关的后续 Pages acknowledgement 覆写 deployment lane，并在 edition 变成历史后留下误导终态；另外 publication failure incident 在后续成功恢复后此前不会自动关闭。两者都不是当前线上故障，但属于 MNT-20260830-01 的耐久回执/incident 生命周期剩余缺口。
- **2026-09-01 close-state update:** 本条继续保持 `in_progress`。正常 Daily、degraded fallback、same-edition revision 与 locale repair 已有真实生产证据，但仍需修复 deployment acknowledgement 的 edition/commit 归属和 publication incident 自动收敛，并满足 exact wake 生产验收与连续无人干预 Daily 的既定关闭条件后才能 `resolved`。

---

- **2026-09-19 closeout:** 本轮复核确认 Daily wake、durable packet、11:20 normal editorial、publication/locale/media 与连续自然期次已具备真实证据，且实际长期任务为唯一启用的“游戏圈每日简报”，精确 10:20/11:20 Asia/Shanghai；旧 PM 任务已禁用。但 deployment attribution 仍真实复现：普通代码部署会把 latest edition 顶层 deployment mainSha 覆写为无关代码 commit。本分支将 deploy acknowledgement 改为仅接受显式 `edition_id` 的 workflow_dispatch；publisher/media/bundle/SLA 均传递 exact edition，普通 main push 只部署站点、不再修改 edition state。合并后需用一次显式 edition 部署验证回执并确认普通 push 不污染状态，满足后关闭。

- **2026-09-19 final verification:** PR #135 将 Pages deployment acknowledgement 改为只有显式 `edition_id` 的 `workflow_dispatch` 才能写 edition state，publisher/media/bundle/SLA 均传递 exact edition；普通 `main` push 只部署站点。合并后的真实 Pages run 35446346218 成功，`Acknowledge deployment outcome` 步骤按设计为 skipped；同时 `automation/status/2026-09-19-daily.json` 的 deployment 仍保持此前内容发布 `mainSha=b7fbcdc72f771d64a8c55fad96cb9afae5fd274b`、runId 35439551149，没有被代码合并 `92f02f6…` 覆写。结合既有 exact wake、durable packet、Canonical/locale/media、连续 Daily 与单一长期 Scheduled Task 证据，本条剩余 deployment attribution 缺口已闭合，Close when 已满足。

## MNT-20260901-01 — event ledger 错记窗口并漏识别平台级主体

- **Discovered:** 2026-09-01
- **Priority:** P1
- **Area:** discovery / event ledger / subject identity
- **Status:** resolved
- **Evidence:** 2026-08-31 同版采集暴露两类独立但同属 discovery identity/observability 的缺陷：`timeRelation:"outside"` 或 `prior-24h-audit` 的候选仍把当前 edition 写入 durable `windowsSeen`；同时 PlayStation Blog 的 State of Play 一手新闻虽已打开 primary evidence，却因不是游戏标题 registry 中的作品而停在 `requires_subject_identity`。长期还存在 undecided Tier-C unknown-time 页面持续污染 durable ledger 的噪音。
- **Risk:** `windowsSeen` 会错误暗示候选属于已经截止的 edition，Tier-C 噪音削弱长期 ledger 可读性；平台级 recurring topic 即使有高质量一手证据也可能被 subject gate 压住，形成真实漏报风险。
- **Proposed resolution:** `windowsSeen` 只对 `window`、`unknown` 或 legacy 缺失 relation 的 snapshot 追加；未做编辑决定且未 active tracking 的 Tier-C 不进入 durable ledger；平台 recurring subject 采用 source-scoped resolver，不能把普通文本中的相同短语跨来源误判为主体。
- **Close when:** outside/prior-audit 不再占用 edition window；下一正确 window 能正常追加；Tier-C undecided 噪音被清理；State of Play 只在 Sony/PlayStation owning source 下解析为 canonical subject；完整 Verify 通过并在真实 2026-09-01 Daily packet 中恢复为可直接编辑候选。
- **Resolution:** [PR #83](https://github.com/fallw1nd/daily-game-brief/pull/83) / merge commit `c76eb4dec9fb4ab4850ddf967d920f2999784c16` 已实现 source-scoped `state-of-play` identity、缺失 subject 时的 canonical fallback、`windowsSeen` relation guard、Tier-C durable pruning 与回归测试。没有改 production archive、固定窗口、cron、Scheduled Task 或 schema；已存活 A/B 事件过去被错误写入的历史 `windowsSeen` 不做追溯重写，避免为可观测性字段修改历史事实数据。
- **Verification:** PR #83 Verify run [33464583326](https://github.com/fallw1nd/daily-game-brief/actions/runs/33464583326) 通过；同日重新生成的 exact `2026-09-01-daily` packet 中，State of Play 获得 `subjectKey:"state-of-play"`、A-tier、window、opened PlayStation Blog primary evidence，并进入正常 Daily 编辑/发布链。关闭条件满足。

## MNT-20260901-02 — Daily degraded fallback 误用 PM 标题与 upcoming 契约

- **Discovered:** 2026-09-01
- **Priority:** P0
- **Area:** Daily SLA / degraded publication
- **Status:** resolved
- **Evidence:** `2026-09-01-daily` 的 11:00 SLA run [33464596564](https://github.com/fallw1nd/daily-game-brief/actions/runs/33464596564) 已选出一个符合 degraded 门槛的 A-level event，但生成 `晚报｜Young Suns`，被 publisher 以 Daily archiveTitle 必须 `日报｜` 拒绝；同一旧二分支还把 Daily upcoming mode 设为 PM 的 `inherit_and_patch`。
- **Risk:** 当 ChatGPT editorial 未在 SLA 前完成时，Daily 的零 AI 兜底会在已有高置信证据的情况下仍无法出版，直接破坏 12:00 liveness；若只修标题而不修 upcoming mode，还可能让 Daily 日历继承语义偏离正式契约。
- **Proposed resolution:** degraded period 显式三分支映射：AM=`早报｜`、PM=`晚报｜`、Daily=`日报｜`；AM/Daily=`replace`、PM=`inherit_and_patch`；未知 period fail closed，并保留 AM/PM 回归。
- **Close when:** Daily 与 legacy AM/PM 回归全部通过；exact-edition SLA 用当前 main 重跑后能成功写出 degraded Daily baseline；不改变固定窗口、schema、Scheduled Task 或正常 editorial 决策。
- **Resolution:** [PR #85](https://github.com/fallw1nd/daily-game-brief/pull/85) / merge commit `47d0840d65d2a59e26f6aebca46a9997288dc4fa` 将 archive prefix 与 upcoming mode 改为显式 period mapping，并对未知 period fail closed。
- **Verification:** PR #85 Verify run [33464922054](https://github.com/fallw1nd/daily-game-brief/actions/runs/33464922054) 通过；随后重跑同一 exact-edition SLA job，成功创建 `2026-09-01-daily` degraded Canonical baseline，之后同版授权 revision 再恢复为正常编辑版。关闭条件满足。

## MNT-20260901-03 — degraded placeholder 在正式同版 revision 后残留

- **Discovered:** 2026-09-01
- **Priority:** P1
- **Area:** publisher / same-edition revision / data quality
- **Status:** resolved
- **Evidence:** `2026-09-01-daily` 的 SLA degraded baseline 先生成了 Young Suns 的 `[自动事实清单]` 条目，并错误将文章 slug `rebuilding-better-together-for-the-1-0` 当作主体 `title_key`。随后正式 editorial revision 使用安全 overlay 语义：旧 Canonical 默认保留、只有相同 `title_key` 才替换。由于 degraded placeholder 的主体识别已错，正式 revision 无法匹配它，导致该英文摘录式 placeholder 与正式中文新闻并存到 NO.022 页面。
- **Risk:** degraded 只应是 SLA 保底状态，却可能永久穿透到正式编辑版；错误 `title_key`、`[自动事实清单]` headline、截断英文摘要和内部枚举会破坏最终版编辑一致性。若直接改成“revision 中未提到的旧条目全部删除”，又会破坏现有防误删安全语义。
- **Proposed resolution:** 普通 Canonical 仍保持 omission-preserving；只有 headline 以 `[自动事实清单]` 开头的 degraded placeholder 进入清理路径。正式 include 先按 `title_key` 匹配；若 degraded 阶段识别错主体，则允许唯一 exact primary source URL 匹配，并复用原 entry ID / verified media；未被正式 editorial 重新确认的 degraded placeholder 删除。
- **Close when:** 回归覆盖 unmatched degraded placeholder cleanup、source-URL replacement 与 stable entry/media preservation；完整 Verify 通过；NO.022 同版 revision 不改 issueNumber 或固定窗口，且生产 Canonical 不再含 `[自动事实清单]` / Young Suns 错误条目；Pages 成功部署最终修订。
- **Resolution:** [PR #87](https://github.com/fallw1nd/daily-game-brief/pull/87) / merge commit `eca8407648059b7a76f1df0fac2e7fae3a57af08` 将 degraded placeholder 与普通 Canonical 分流，增加唯一 source-URL replacement fallback，并保留普通条目的 omission-preserving 语义与已验证媒体复用。
- **Verification:** PR #87 head `4f017ec82c307ba3e2d89c3057c753836f4a7b97` 的 Verify run [33469021421](https://github.com/fallw1nd/daily-game-brief/actions/runs/33469021421) 通过；随后 exact `2026-09-01-daily` cleanup revision 由 trusted publisher 成功写回 NO.022，issueNumber 仍为 22、固定窗口仍为 `(2026-08-31 10:10, 2026-09-01 10:10]`，正式 Canonical 保留 7 条编辑新闻并移除 Young Suns degraded placeholder；最终 Pages run [33469873521](https://github.com/fallw1nd/daily-game-brief/actions/runs/33469873521) 成功。关闭条件满足。

## MNT-20260901-04 — 知名评分事件缺少原媒体直采，导致依赖二手转述

- **Discovered:** 2026-09-01
- **Priority:** P1
- **Area:** discovery / reviews / source provenance
- **Status:** resolved
- **Evidence:** `2026-09-01-daily` 漏报修订中，《鬼武者 Way of the Sword》IGN 10 分最初只能由 active 的 3DM discovery 页面进入 immutable packet；当时 `config/news-sources.json` 已有 GameSpot 直采 RSS 与 reviews capability，却没有 IGN 直采源，因此最终稿只能按 3DM 转述的 `media_report` 边界处理。新增 IGN RSS 后，read-only GitHub runner observation [33488938868](https://github.com/fallw1nd/daily-game-brief/actions/runs/33488938868) 直接取得 `Onimusha: Way of the Sword Review` 与 `The Blood of Dawnwalker Review`，两篇均带 `2026-08-31T15:00:00Z` 发布时间并处在该 Daily 窗口内；过滤前 IGN 20 条候选、unknown-time 为 0。加入仅针对 Best Buy/Amazon/deal/pre-order 的 bounded commerce filter 后，第二次 observation [33489262329](https://github.com/fallw1nd/daily-game-brief/actions/runs/33489262329) 仍成功，IGN 保留 18 条、过滤 2 条、两篇目标 Review 均保留，unknown-time 仍为 0。
- **Risk:** 若重量级评分媒体没有原站 discovery，简报会依赖中文或第三方转述是否恰好命中，既可能漏报，也会把本可直接核验的评分降成 relay/discovery provenance；同一问题会反复出现在 IGN 等媒体的高关注大作开分。
- **Proposed resolution:** 将 IGN Games RSS 以 `media + high`、`news/reviews/features/interviews` capabilities 接入，先 shadow 实测再升 active；保留 GameSpot 现有 active 直采。对 IGN feed 只过滤明确购物/促销噪音，不把普通 Review 一律误分类成 `review-score`；只有标题明确出现评分解禁/开分/聚合分等信号时使用特殊事件类型。Metacritic/OpenCritic 不以普通 HTML/RSS 源冒充“开分时间”来源：聚合分是可变状态，后续应采用 durable snapshot/change detection 的 score-surface observer 后再进入固定窗口生产链。
- **Close when:** 两次 GitHub-hosted shadow observation 均证明 IGN RSS 可用且时间稳定；bounded filter 保留目标 Review；IGN source promotion 与 filter 有回归测试；完整 `npm run check` 通过；修复合并后至少一次 read-only/production collector 以 `mode=active` 看到 IGN healthy 且能直接形成 Review candidates；不修改 Daily 固定窗口、schema、历史 Canonical 或 Scheduled Task。
- **Resolution:** [PR #98](https://github.com/fallw1nd/daily-game-brief/pull/98) / merge commit `485fc3ba0474a8a2ae98ad72879c354e484184b3` 将 `ign-games` 以 `media + high`、`news/reviews/features/interviews` capabilities 正式升为 active，保留 GameSpot 现有 active 直采，并加入 bounded commerce filter、source registry / filter 回归测试与来源策略文档；普通单篇 Review 仍按 `reviews` lane 处理，不因来源品牌自动升级为 `review-score`。Metacritic/OpenCritic 的聚合分继续明确留给后续 durable snapshot/change-detection score-surface 机制，避免用当前页面状态伪造固定窗口内的“开分时间”。
- **Verification:** shadow observation runs [33488938868](https://github.com/fallw1nd/daily-game-brief/actions/runs/33488938868) 与 [33489262329](https://github.com/fallw1nd/daily-game-brief/actions/runs/33489262329) 均成功；PR #98 最终 Verify run [33490339002](https://github.com/fallw1nd/daily-game-brief/actions/runs/33490339002) 通过完整 `npm run check` 并合并到 `main`。合并后 read-only acceptance run [33494171240](https://github.com/fallw1nd/daily-game-brief/actions/runs/33494171240) 成功：19/19 active sources healthy，`ign-games` 为 `mode:"active"` / `status:"ok"`，直接形成 `Onimusha: Way of the Sword Review` 与 `The Blood of Dawnwalker Review` 两条 `reviews` lane 候选，两者均保留 `2026-08-31T15:00:00Z` 精确发布时间并位于目标 Daily window。此次验收没有写入 automation state、packet、Canonical、public data、固定窗口、schema 或 Scheduled Task，关闭条件全部满足。

---

## 2026-09-02 append-only follow-up

### Follow-up — MNT-20260830-01

本段是既有 `MNT-20260830-01` 的追加记录，不是新问题。

- **2026-09-02 production evidence:** `2026-09-02-daily` 再次验证单一 GitHub scheduler liveness 风险：10:10 collector 与后续 SLA 均发生明显延迟，而 10:20 的长期 ChatGPT Daily 任务当时按旧 contract 先消费历史 English backlog，再检查 missing-packet wake，因此当天独立 wake 机会被历史 locale 工作占用，NO.023 最终先进入 degraded publication。该现象属于本条既有“跨调度器缺包时必须保留独立 liveness backstop”的同一根因，不另开重复 MNT。
- **2026-09-02 resolution follow-up:** [PR #100](https://github.com/fallw1nd/daily-game-brief/pull/100) / merge commit `519a06c8287a450a2121fa9c751810c969926da3` 将 Daily Scheduled Task contract 的顺序调整为 Canonical → 当前 Daily missing-packet wake → 至多一个历史 English repair，保证历史 locale backlog 不再抢占当天 liveness 机会；同时保留 GitHub 对 collection、SLA、publication、deployment 的单一恢复责任。现有长期 Scheduled Task 已同步读取当前 `main` contract，没有新增第二个 Daily task。
- **2026-09-02 close-state update:** 本条继续保持 `in_progress`。这次事故证明修复必要，但发生故障时旧顺序尚未触发 exact wake，因此仍缺“真实生产中由 10:20 backstop 写 wake → exact packet acknowledgement → exact SLA/normal publication”的关闭证据；既定连续无人干预 Daily 条件也仍需自然积累，不人为制造缺包事故。

## MNT-20260902-01 — 同版 revision 把当前 degraded edition 当作 adjacent edition

- **Discovered:** 2026-09-02
- **Priority:** P1
- **Area:** discovery / same-edition revision / adjacent deduplication
- **Status:** resolved
- **Evidence:** NO.023 先由 SLA degraded fallback 发布后，授权同版 revision 的 collector 仍用 `public/data/latest.json` 作为 adjacent edition。由于 latest 已经是 `2026-09-02-daily` 本身，collector 会把当前 degraded Canonical 中已经出现的事件当成“上一期已报道”并去重，导致《No Rest for the Wicked》等应进入正式 revision 的候选被隐藏。
- **Risk:** degraded baseline 一旦成为 latest，同版正式修订会对自己去重，造成高价值候选漏入 packet；最终版可能无法替换/清理 degraded 内容，即使上游来源和时间窗口都正确。
- **Proposed resolution:** same-edition revision 必须从 manifest 找到当前 edition 的真实前一 edition 作为 adjacent；新期仍使用 latest，历史期按 manifest 邻接关系解析。Scheduled liveness 顺序问题继续归 `MNT-20260830-01`，不与本条混合关闭条件。
- **Close when:** new/same-edition/historical/first-edition adjacency 回归通过；完整 Verify 通过；真实 `2026-09-02-daily` revision packet 的 `adjacentEdition` 为 `2026-09-01-daily`，并恢复 degraded edition 中被自去重的窗口内候选；正式 revision 成功发布且 Pages 部署成功。
- **Resolution:** [PR #100](https://github.com/fallw1nd/daily-game-brief/pull/100) / merge commit `519a06c8287a450a2121fa9c751810c969926da3` 修正 published same-edition revision 的 adjacent resolver，并加入 `scripts/adjacent-edition.test.mjs` 回归；未修改固定窗口、schema、期号或历史 archive。
- **Verification:** PR #100 合并后重新生成的 immutable packet blob `aac6bd99abf3bceaf8b4210b58071c551e1b3ed6` 明确记录 `editorialInput.adjacentEdition:"2026-09-01-daily"`，并重新包含《No Rest for the Wicked》延期、Turok: Origins 等 NO.023 正式 revision 候选。trusted publisher run [33604611326](https://github.com/fallw1nd/daily-game-brief/actions/runs/33604611326) 验证通过并以 commit `4f9ac246a4a6b5473cbc9398ab2fde462c34ed96` 写回 issue 23；媒体后续 commit `08e2eb38032ef8497699a785815c85f18b3f48a7` 成功补图，最终生产 Pages 在 locale repair 后以 main `706891f5737c78482f5615e4b2a79b86ce5cdfb9` / run [33605065664](https://github.com/fallw1nd/daily-game-brief/actions/runs/33605065664) 成功部署。关闭条件满足。

## MNT-20260902-02 — 同版 revision 英文 Overlay 未按最终稳定 Canonical ID 顺序生成

- **Discovered:** 2026-09-02
- **Priority:** P1
- **Area:** i18n / trusted publisher / same-edition revision
- **Status:** resolved
- **Evidence:** NO.023 正式 same-edition revision 中，Canonical 正确复用了 degraded baseline 的稳定 entry ID 与已有 edition 顺序；但 normal English planner 先按 editorial include/eventKey 顺序生成 Overlay。validator 因此报 `entryId/order does not match canonical entry`，中文 Canonical 正常发布而 `localeEn` 降级为 `editorial-overlay-invalid`，需要额外 locale-only repair 才恢复英文。
- **Risk:** 每次同版 revision 只要发生 stable-ID 复用或最终 Canonical 顺序与当前 editorial include 顺序不同，英文首轮都会无谓降级，产生额外 workflow、incident、Pages 部署和人工恢复负担；中文事实不受影响，但 bilingual 交付不能一次完成。
- **Proposed resolution:** normal English planner 在 eventKey → stable `entryId` 绑定后，按最终 Canonical entries 顺序重排 Overlay；未知或无法映射的 ID 仍保留给现有 validator fail closed，不能通过排序掩盖非法 draft。locale-repair 继续直接使用 Canonical ID，不改变其安全边界。
- **Close when:** 回归复现 preserved stable IDs 与 editorial include 顺序不同的 same-edition revision 并首轮生成 valid Overlay；完整 Verify 通过；修复合并；下一次真实同版 revision 在 normal publisher 首轮直接得到 `localeEn=available`，无需单独 locale-repair。不得为验收人为修改已完成的 NO.023。
- **Resolution:** [PR #102](https://github.com/fallw1nd/daily-game-brief/pull/102) / squash merge commit `c3b2d9219ae13db53d51390aae9a8626f57a034f` 已将 `buildEnglishOverlay()` 的 eventKey 草稿在 stable ID 解析后按最终 Canonical 顺序排序，并新增 `scripts/bilingual-revision-order.test.mjs`；不修改 Canonical、固定窗口、期号、schema、Scheduled Task 或生产数据。
- **Verification:** PR #102 head `b64055904597716569d4edb41fef395196df48cd` 的 Verify run [33605873758](https://github.com/fallw1nd/daily-game-brief/actions/runs/33605873758) 完整通过 `Validate, test, and build`。本次 NO.023 的实际英文已在修复合并前通过 locale-only trusted repair 恢复：main `706891f5737c78482f5615e4b2a79b86ce5cdfb9`、durable `localeEn.status:"available"`、最终 Pages run [33605065664](https://github.com/fallw1nd/daily-game-brief/actions/runs/33605065664) 成功。由于这条生产修复走的是 locale-repair 而非 PR #102 修改后的 normal revision path，最后一个生产关闭条件尚未满足，本条保持 `in_progress`。
- **2026-09-03 production close verification:** `2026-09-03-daily` 是 PR #102 合并后的下一次真实 same-edition revision。normal trusted publisher run [33738320922](https://github.com/fallw1nd/daily-game-brief/actions/runs/33738320922) 在首轮完成 evidence validation、build、atomic publication 与 Canonical/locale acknowledgement；`Acknowledge repaired English locale` 与 degraded-English incident 步骤均未运行，durable state 直接记录 `localeEn.status:"available"`。最终 production state 保持 `editorial:"valid"`、`publication:"committed"`、`localeEn:"available"`，无需 locale-only repair，满足本条最后一个生产关闭条件。

---

## 2026-09-03 append-only follow-up

### Follow-up — MNT-20260830-01

本段是既有 `MNT-20260830-01` 的追加记录，不是新问题。

- **2026-09-03 production evidence:** 10:20 长期 ChatGPT Daily 任务在北京时间约10:24正常执行并成功写入 exact `automation/wake/2026-09-03-daily.json`；GitHub 随后于10:26将 `2026-09-03-daily` packet 持久化为 ready。但当时 contract 要求 wake invocation 提交后立即停止，且同一长期任务当天没有第二次运行机会，因此 ready packet 一直没有 Canonical submission，11:00 旧 SLA 将其标为 `timed_out` 并发布 degraded NO.024。这证明“wake 成功”本身不足以保证 SLA 前完成编辑，仍需要独立的后续 editor pass。
- **2026-09-03 resolution follow-up:** [PR #103](https://github.com/fallw1nd/daily-game-brief/pull/103) 先建立 one-task second-pass contract；ChatGPT Tasks 平台随后明确拒绝同一任务10:20/10:32的一小时内双运行，因此最终 production commit [`d155f0b`](https://github.com/fallw1nd/daily-game-brief/commit/d155f0b24c2619449f2ed5c28622a1adb02a5c32) 将唯一长期任务改为10:20与11:20两个 exact invocation，并把 GitHub 11:00 watchdog 限定为 packet/recovery preflight、真正 degraded fallback 延后至11:40。实际 task `6a86ccc265fc8191a6c72a6bab1cdcea` 已原地更新，仍为唯一启用 Daily task；未创建第二个长期任务。
- **2026-09-03 close-state update:** 本条继续保持 `in_progress`。9月3日事故提供了“10:20 wake → exact packet acknowledgement”的真实证据，但新10:20/11:20结构是在事故后上线，尚缺一次自然生产中“10:20需要 wake → GitHub packet ready → 11:20 safety pass 正常提交 → 11:40前 normal publisher 接管”的闭环，以及既定连续无人干预 Daily 证据；不人为制造缺包事故来凑关闭条件。

### Follow-up — MNT-20260828-05

本段是既有 `MNT-20260828-05` 的追加记录，不是新问题。

- **2026-09-03 recurrence:** NO.024 从 degraded baseline 正式 same-edition revision 后，`Another Eden Begins` 正文已变为正常中文编辑稿，但 publisher 复用已验证图片时原样复制 degraded 阶段自动生成的 alt，导致 alt 仍含 `[自动事实清单]`。这说明 PR #37 只覆盖 title backfill，尚未覆盖 same-edition revision 的 verified-media reuse 路径。
- **2026-09-03 resolution follow-up:** [PR #105](https://github.com/fallw1nd/daily-game-brief/pull/105) / merge commit `d86ebb10041b6e55ce7e0e26b8cb09da36669c6f` 扩展媒体复用逻辑：只有旧 alt 精确等于旧 entry 的 deterministic generated editorial alt 时，才按新 title/headline 重建；manual/source-authored alt 保持不变。回归覆盖 degraded source-URL replacement 与 manual alt preservation；同时只修正 NO.024 latest/archive 的这一处 accessibility alt，不改变事实、期号、窗口、来源、图片二进制或英文 Overlay。one-shot bounded run [33741973599](https://github.com/fallw1nd/daily-game-brief/actions/runs/33741973599) 与标准 PR Verify run [33742315538](https://github.com/fallw1nd/daily-game-brief/actions/runs/33742315538) 均通过完整 `npm run check`，Pages run [33742426044](https://github.com/fallw1nd/daily-game-brief/actions/runs/33742426044) 成功；NO.024 latest/archive 当前为同一 blob，修正后的 alt 已与正式 headline 同步。
- **2026-09-03 close-state update:** 本条仍保持 `in_progress`。新的 same-edition revision 防复发与 NO.024 当前数据已经修正，但原 Close when 还要求已知 `2026-08-28-am` Gravhounds 历史 stale alt 被安全修正；本次授权范围是今天的生产事故，不顺带修改该历史 archive。

---

## 2026-09-04 append-only follow-up

### Follow-up — MNT-20260830-01

本段是既有 `MNT-20260830-01` 的追加记录，不是新问题。

- **2026-09-04 production evidence:** 唯一长期 ChatGPT Daily task 的 10:20 invocation 再次写入 exact `automation/wake/2026-09-04-daily.json`；GitHub packet run [33829110734](https://github.com/fallw1nd/daily-game-brief/actions/runs/33829110734) 随后于北京时间约10:22将 immutable `2026-09-04-daily` packet 持久化为 ready。实际 Scheduled Task 回读显示同一 task 当天 11:20 safety pass 确实再次运行；该 pass 提交的首个 editorial decision 进入 publisher run [33833166636](https://github.com/fallw1nd/daily-game-brief/actions/runs/33833166636)，但 validator 以 `decisions[26]: sharedFactFrame.platforms must match canonical platform decision` 拒绝。修正后的同 edition submission 由 normal trusted publisher run [33833858160](https://github.com/fallw1nd/daily-game-brief/actions/runs/33833858160) 成功提交 Canonical，并直接得到 `localeEn=available`，没有进入 degraded fallback。由于 durable `editorial-valid` 与 publication commit 均落在北京时间11:40之后约几十秒，本次虽然证明“10:20 wake → packet ready → 11:20 第二次模型机会 → normal publisher”链路真实存在，但没有满足既定“11:40前 normal publisher 接管”的关闭条件。
- **2026-09-04 resolution follow-up:** [PR #109](https://github.com/fallw1nd/daily-game-brief/pull/109) / squash merge commit `9504dd22055193c0b6484f5e6a6ce64a79d84583` 在不改变 10:20/11:20 task、11:00 preflight、11:40 degraded deadline、12:00 plannedAt、固定窗口或 production data 的前提下，为 `docs/SCHEDULED_TASK_PROMPT.md` 增加 validator-shaped pre-submit self-check，要求 `sharedFactFrame.subjectTitleKey/platforms` 与最终 title/platform decision 一致，并让 durable `validationErrors` 只驱动同字段修复；trusted publisher 同时增加 same-edition 成功后的 `Editorial publication failed: <edition>` incident 自动收敛。PR #109 Verify run [33837992896](https://github.com/fallw1nd/daily-game-brief/actions/runs/33837992896) 完整成功。
- **2026-09-04 incident convergence:** 首次 invalid submission 创建的 incident [#107](https://github.com/fallw1nd/daily-game-brief/issues/107) 在确认同 edition normal publisher 已成功后关闭；以后相同恢复路径由 trusted publisher 自动关闭，不再依赖人工补账。
- **2026-09-04 close-state update:** `MNT-20260830-01` 继续保持 `in_progress`。当前结构已证明第二次 editorial opportunity 与 exact packet handoff 可工作，但仍需下一次自然无人干预的 wake 场景在 11:20 safety pass 首次提交即通过 validator、并在 11:40 前由 normal publisher commit；原条目要求的连续无人干预 Daily 证据也继续自然积累，不人为制造事故。

## MNT-20260907-03 — 今日重点首条未使用编辑指定 leadEntryId

- **Discovered:** 2026-09-07
- **Priority:** P2
- **Area:** editorial presentation / lead selection
- **Status:** resolved
- **Evidence:** 生产页面资源与 main `a57e1ed` 构建一致。NO.028 archiveTitle 为 DON’T NOD、leadEntryId 为 industry-0；App.tsx:411 和 EnglishApp.tsx:201 按 focus/news/releases/industry 拼接选首条，实际选择 Civilization VII 的 news-0。loader 与 entriesForSection 未作头条重排。
- **Proposed resolution:** 两种语言优先使用有效 leadEntryId 对应条目作为视觉头条，剩余重点去重；只为没有有效指定头条的兼容输入保留原回退。
- **Close when:** 回归覆盖指定头条不在 news 首位及旧数据回退；中英文实屏确认 H1 与视觉头条主题一致，完整检查通过且修复合并。

- **2026-09-08 integration:** [PR #111](https://github.com/fallw1nd/daily-game-brief/pull/111) 已合并至main 3478dc9；[CI验证](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184236504)通过，319项测试、29期数据与英文校验、构建通过。[Pages部署](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184338320)成功。2026-09-08线上首页与新版JS/CSS均HTTP 200，资源名与构建一致；NO.029、英文及日历来源归档可读。浏览器实屏关闭条件仍未满足，保持in_progress。

## MNT-20260907-04 — Daily 窗口展示丢失跨日信息

- **Discovered:** 2026-09-07
- **Priority:** P2
- **Area:** edition metadata / time presentation
- **Status:** resolved
- **Evidence:** NO.028 的窗口为 2026-09-06 10:10 至 2026-09-07 10:10；App.tsx 与 EnglishApp.tsx 均通过 timeOnly(slice(11)) 展示两端，最终字符串为 10:10-10:10，掩盖跨日关系。生产数据本身正确。
- **Proposed resolution:** 显示两端日期或明确“前日10:10至当日10:10”，保留时区与真实时间，不改生产窗口。
- **Close when:** 中英文 Daily、legacy AM/PM、跨月窗口展示回归通过；实屏显示跨日关系、完整检查通过且修复合并。

### 2026-09-07 sample verification — MNT-20260907-03 / MNT-20260907-04

- **Resolution:** 独立分支 `codex/editorial-reading-sample` 的 `view=reading` 样例共用中英文 ReadingApp；readingLead 优先采用有效 leadEntryId，完整 article 不重复；readingWindow 保留两端日期与 Asia/Shanghai。原站默认入口与生产数据不变。
- **Verification:** 新增样例回归覆盖指定头条不在news首位、逐条唯一锚点、Daily/legacy/跨月窗口、主题与配色、核验展开、历史日历、搜索源锚点、无图、图片加载失败和英文不可用。整体结果记录在 docs/READING_SAMPLE.md；未做浏览器实屏验收、未合并或部署，生产关闭条件仍未满足，保持 in_progress。

- **2026-09-08 integration:** [PR #111](https://github.com/fallw1nd/daily-game-brief/pull/111) 已合并至main 3478dc9；[CI验证](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184236504)通过，319项测试、29期数据与英文校验、构建通过。[Pages部署](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184338320)成功。2026-09-08线上首页与新版JS/CSS均HTTP 200，资源名与构建一致；NO.029、英文及日历来源归档可读。浏览器实屏关闭条件仍未满足，保持in_progress。

## MNT-20260908-01 — 阅读样例图片尺寸声明与显示比例不一致

- **Discovered:** 2026-09-08
- **Priority:** P2
- **Area:** reading sample / media layout
- **Status:** resolved
- **Evidence:** 样例Photo把封面统一声明160×160；CSS在图片加载后采用auto比例。手机新闻图同时指定16:9及180/240px max-height，可能额外裁切或改变占位。此问题限于未发布样例。
- **Proposed resolution:** 按已验证aspect为封面设置占位；新闻图片由16:9容器确定高度，手机普通图限制宽度；保留原图与来源；失败时采用已有文字回退。
- **Close when:** 方/竖/横封面与主图加载策略回归通过；完整检查成功；允许的浏览器环境确认320/390/640px与桌面无额外裁切、加载位移和失败空列；用户接受样例后按既有流程集成。
- **Resolution:** 本地codex/editorial-reading-sample已增加比例容器与一致width/height，去掉冲突max-height；图标与动效优化一并记录于docs/READING_SAMPLE.md。
- **Verification:** 2026-09-08 npm run check 通过：64个测试文件、315项测试、28期数据及英文校验、生产构建。未进行实屏测量，不标为resolved。

- **2026-09-08 integration:** [PR #111](https://github.com/fallw1nd/daily-game-brief/pull/111) 已合并至main 3478dc9；[CI验证](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184236504)通过，319项测试、29期数据与英文校验、构建通过。[Pages部署](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184338320)成功。2026-09-08线上首页与新版JS/CSS均HTTP 200，资源名与构建一致；NO.029、英文及日历来源归档可读。浏览器实屏关闭条件仍未满足，保持in_progress。

## MNT-20260908-02 — 空发售清单导致日历整栏消失

- **Discovered:** 2026-09-08
- **Priority:** P2
- **Area:** release calendar / reading sample
- **Status:** resolved
- **Evidence:** 本地归档9月1日至7日upcoming均为空，9月7日sourceReport说明以replace提交空列表；8月31日有27条，10条仍处于9月7日之后15天范围内。原站和样例以数组长度隐藏入口与栏目。
- **Proposed resolution:** 样例保留栏目，沿用最近非空快照中仍在窗口内的记录并明确未重新核验；独立显示加载失败和空状态。后续编辑生产流程应调查持续空清单的原因。
- **Close when:** 窗口边界/跨年/来源提示/失败重试测试通过；允许环境完成人工验收并集成；生产编辑恢复持续核验发售清单，有实际期次证据。
- **Resolution:** 本地样例已实现，未修改生产数据或发布流程。
- **Verification:** npm run check通过：64个测试文件、319项测试、28期数据/英文校验及构建。未进行实屏验收，生产根因仍待处理。

- **2026-09-08 integration:** [PR #111](https://github.com/fallw1nd/daily-game-brief/pull/111) 已合并至main 3478dc9；[CI验证](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184236504)通过，319项测试、29期数据与英文校验、构建通过。[Pages部署](https://github.com/fallw1nd/daily-game-brief/actions/runs/34184338320)成功。2026-09-08线上首页与新版JS/CSS均HTTP 200，资源名与构建一致；NO.029、英文及日历来源归档可读。浏览器实屏关闭条件仍未满足，保持in_progress。

### 2026-09-08 release follow-up

- 发布核对时发现其他工作已通过PR #112合并生产发售日历修复（main 3f61538）。已无冲突同步并保留其全部脚本和编辑约束改动，本次后续提交仅补充本维护日志，不改动该修复。MNT-20260908-02继续等待实际期次的持续核验证据。
- **Integration verification:** 同步PR #112后，类型检查、326项测试（66文件）、29期数据/英文校验与生产构建通过；线上资源保持一致。

- **2026-09-08 coverage finding:** PR #112恢复继承后，refreshRange仍将旧期次日期视为完整核验边界，只查询窗口尾部，无法补回早期遗漏。实测六源发现100条待核验游戏/平台记录，另有12条受上限影响；现有列表明显不是完整发售集合。
- **Bounded follow-up:** 以完整15天扫描替代尾部扫描；增加Steam/Nintendo/Xbox/PlayStation与独立跨平台月历发现，优先知名登记与跨来源线索、按来源分配名额、记录失败和截断，并交由原编辑流程打开官方来源后采用。详见docs/RELEASE_CALENDAR.md。保持in_progress，等待自然期次实际新增/延期核验及平台覆盖证据。

- **2026-09-08 follow-up merged:** [PR #113](https://github.com/fallw1nd/daily-game-brief/pull/113)已合并main 3678ffc。[Verify #688](https://github.com/fallw1nd/daily-game-brief/actions/runs/34201134090)通过：338项测试、29期数据/英文校验与构建；六源真实发现及断网packet构建验证完成。[正式部署](https://github.com/fallw1nd/daily-game-brief/actions/runs/34201347323)成功；线上index-DSqaRc80.js、ReadingApp-B9jszoPr.css及ReadingApp-C9Rc_oAx.js均HTTP 200，160/112px封面规范已在生产资源中确认。封面展示与自动发现代码完成不等于覆盖问题已关闭；等待后续自然期次采用的一手核验记录。

### 2026-09-08 manual acceptance — MNT-20260907-03 / MNT-20260907-04 / MNT-20260908-01

用户在本次系统审查前明确确认“人工验收完成”。结合各条既有回归、PR #111/#113 和部署证据，上述三个展示问题关闭；保留此前未验收的历史记录。MNT-20260908-02 的展示验收完成，但持续日历核验仍等待自然期次证据。

- **2026-09-19 closeout:** 原“空数组导致整栏消失/无法持续核验”问题已完成生产闭环。NO.038/039/040 的日历分别恢复到7/10/13项，并在2026-09-19同时含 PC、Xbox Series X|S、PS5、Nintendo Switch 2；PR #129/#130 修复 degraded refresh 与完整日期 patch。发现层仍明确标记 partial/omitted，这属于设计边界而非本条故障，不宣称全球全平台穷尽覆盖。

## MNT-20260908-03 — 定时选期 JSON 污染 Actions output 与恢复依赖缺失

- **Discovered:** 2026-09-08
- **Priority:** P1
- **Area:** scheduled collection / SLA recovery
- **Status:** resolved
- **Evidence:** [watchdog run 34203862156](https://github.com/fallw1nd/daily-game-brief/actions/runs/34203862156)，job 101988689341 的 Select immutable due edition 报 Invalid format '{'。resolve-due-edition 已自行 append 合法输出，但两条 workflow 又把 JSON stdout 重定向到同一文件。另恢复路径未 npm ci，而 editorialize 新增 jsdom 依赖。
- **Bounded resolution:** 只去除 due resolver 的错误重定向，保留 dispatch resolver 的合法输出；仅在需要缺包恢复时 npm ci。执行真实 CLI 校验输出协议，并检查两条 workflow 接线。归一化测试读入的 CRLF，消除 Windows 假失败，不改发布校验。
- **Close when:** 回归和完整检查通过、合并；后续自然 scheduled run 通过选期，实际恢复路径完成或等效隔离恢复验证有证据。未满足自然运行条件前不标 resolved。

## MNT-20260908-04 — 空解析响应掩盖来源缺口，观察源利用不足

- **Discovered:** 2026-09-08
- **Priority:** P2
- **Area:** source health / discovery coverage
- **Status:** resolved
- **Evidence:** automation/state bc68bb2 的18次观察中 Rockstar、gamescom 均请求成功但平均候选为0；BAFTA 连续失败18次。PC Gamer 有16/18次成功和3条累计独立候选，电ファミ有18/18次成功和2条累计独立候选；本地复核两源各解析40项。active 的 shadow contribution 零值不能解释为没有贡献。
- **Bounded resolution:** 新增 dataStatus、最近有数据时间、最近空响应连续次数与有效响应率，标记贡献指标测量范围，在 Actions summary 展示空/失败来源；PC Gamer、电ファミ转 active，保留可信度和发布核验门槛。BAFTA 的403不绕过访问限制，季节性空源不武断删除。
- **Close when:** 指标兼容/恢复回归通过并合并；自然采集输出独立的数据可用性摘要，新增来源进入候选且继续经过原事实/时间/去重校验。没有采用记录前不宣称提升已发布覆盖率。

- **2026-09-08 local verification:** 实际启用新配置采集成功：374条active候选、110条shadow候选，active请求成功19/21、shadow 8/9；两个晋升源保持过滤后进入active，未将候选写入生产数据。来源失败继续独立降级。

- **Verification (MNT-20260908-03 / MNT-20260908-04):** npm run check 全部通过：69个测试文件、342项测试、29期归档/英文校验、生产构建。真实 resolver CLI 的 packet/publication 输出协议通过；完整检查包含发现网络失败时仍能构建有效编辑包的集成回归。public/data 与基准提交无差异。

### 2026-09-08 merge evidence — MNT-20260908-03 / MNT-20260908-04

[PR #114](https://github.com/fallw1nd/daily-game-brief/pull/114) 已合并 main 59a4171。[Verify #690](https://github.com/fallw1nd/daily-game-brief/actions/runs/34247180226) 全部通过，包含342项测试与29期归档/英文校验。两项继续保持 in_progress：定时输出协议和来源配置已修复，但自然 scheduled/recovery 闭环及来源采用证据仍待观察。现有证据不足以保证无人干预连续成功或无遗漏。

- **Deployment:** [Pages run 34247416179](https://github.com/fallw1nd/daily-game-brief/actions/runs/34247416179) 成功；线上首页HTTP200，仍引用已验收 index-DSqaRc80.js。合并后 npm run check 再次通过342测试、29期归档及英文校验、构建。

### 2026-09-09 recurrence — MNT-20260908-03

- **Evidence:** [run 34303025254](https://github.com/fallw1nd/daily-game-brief/actions/runs/34303025254), job102313832067, 10:25北京，ERR_MODULE_NOT_FOUND: jsdom。PR #114仅为SLA恢复添加依赖，遗漏正常采集路径，造成未生成9月9日packet。collect失败后verify-after-handoff被默认success条件跳过；截至12:19独立scheduled尚未运行，不能当作及时恢复保证。
- **Resolution:** 正常采集按needed安装锁定依赖；失败后只在选期成功、有exact edition、非取消且非授权revision时启动既有SLA恢复。保持既定窗口和发布保护，检查两个editorialize调用入口均先安装依赖。继续以本次真实恢复及发布闭环作为验证证据，不声称GitHub cron能准点启动。

### 2026-09-09 preventive repair — MNT-20260908-02

检查恢复后的发布入口发现，PR #112只更新提示/基线恢复，validateEditorialSubmission仍强制Daily replace，buildDegradedDecision也生成replace。正确的inherit_and_patch正式稿会被拒绝，fallback会跳过日历基线继承。将两处同步为Daily inherit_and_patch，AM/PM语义保留；以真实fallback生成器→submission validator测试覆盖，不改历史数据。

### 2026-09-09 recovery evidence — MNT-20260908-03 / MNT-20260908-02

- **Merged repairs:** [PR #115](https://github.com/fallw1nd/daily-game-brief/pull/115)补齐正常采集依赖并修正失败后的恢复条件；[PR #116](https://github.com/fallw1nd/daily-game-brief/pull/116)统一Daily日历的投稿校验与降级生成语义。[Verify 34310740737](https://github.com/fallw1nd/daily-game-brief/actions/runs/34310740737)与[Verify 34311227139](https://github.com/fallw1nd/daily-game-brief/actions/runs/34311227139)成功，后者包含344项测试。
- **Actual recovery:** [正常采集重试34310959840](https://github.com/fallw1nd/daily-game-brief/actions/runs/34310959840)实际安装依赖并成功生成证据包；[SLA恢复34311118795](https://github.com/fallw1nd/daily-game-brief/actions/runs/34311118795)随后成功发布降级稿。经用户授权开启同一期正式修订，[证据包34311344475](https://github.com/fallw1nd/daily-game-brief/actions/runs/34311344475)成功，未改变9月8日10:10至9月9日10:10的窗口。
- **Natural schedule:** [scheduled 34323325631](https://github.com/fallw1nd/daily-game-brief/actions/runs/34323325631)在北京时间15:20通过Select immutable due edition，输出needed=false并正确跳过已有包的重复采集，无Actions output格式错误。这验证自然选期与幂等分支，不算第二次完整采集。GitHub cron本次迟到约5小时，仍不能保证12:00准点启动；代码修复不等于消除托管调度延迟。
- **Formal publication:** [34343466863](https://github.com/fallw1nd/daily-game-brief/actions/runs/34343466863)成功，将NO.030修订为9条正文、13条官方页面核验的未来发售记录与完整英文版本，main 3b4216f。日期冲突未冒充确认，抢先体验和平台移植单独标注；历史期号与旧期归档不变。[媒体34343587553](https://github.com/fallw1nd/daily-game-brief/actions/runs/34343587553)成功，main b5a8af2，9条新闻配图、12张封面，NHL 27保留明确不可用状态。
- **Calendar scope:** MNT-20260908-02获得本期PC/PlayStation/Xbox/Nintendo实际采用证据；因关闭条件要求自然期次持续核验，仍保持in_progress。73条发现候选受输入预算限制，未宣称本期日历完整覆盖所有发行。

- **Live verification / closure:** [Pages 34343682100](https://github.com/fallw1nd/daily-game-brief/actions/runs/34343682100)成功。2026-09-09线上latest、当期归档、英文索引及英文当期文件均HTTP 200，正文与日历分别9/13，英文索引当期available。MNT-20260908-03的回归、合并、自然选期、实际恢复与正式发布条件已满足，标为resolved；保留上述托管调度延迟限制。发布后完整npm run check通过344项测试、30期归档与英文校验及构建。

- **2026-09-19 closeout:** 来源健康指标已持续落盘到 `automation/health/sources.json`；截至2026-09-19，`denfaminico` 为 active/available 且31/31成功，`pcgamer-news` 为 active/available。NO.040《SophieChat:AI》正式正文实际采用“電ファミニコゲーマー News”作为第二来源，证明新增来源已进入候选并通过原事实/时间/去重与编辑发布链。关闭条件满足。

## MNT-20260909-01 — 标题依赖主体栏导致独立阅读缺少主语

- **Discovered:** 2026-09-09
- **Priority:** P2
- **Status:** resolved
- **Evidence:** 用户指出NO.030标题缺少主语，如“公开由MAPPA制作的片头动画主视觉”，归档/搜索脱离主体栏无法辨别游戏。
- **Bounded resolution:** 按用户授权补全本期9条中英文标题和期标题，同步latest/归档/manifest/英文副本与自动图片alt；在packet提示及编辑契约各加入一句独立可读要求。另记录用户提供的5个中文译名和出处，采用common_translation，不未经核验升为官方。
- **Close when:** 本期数据/英文校验、完整检查及上线一致性通过；后续自然期次标题采用明确主语。保留观察状态，避免仅凭提示变更宣称已杜绝复发。

- **2026-09-09 merged verification:** [PR #118](https://github.com/fallw1nd/daily-game-brief/pull/118)已合并main 2195a3d；[Verify 34345069872](https://github.com/fallw1nd/daily-game-brief/actions/runs/34345069872)成功。344项测试、30期数据与英文校验、构建通过；当期事实投影未变，9条中英文标题补全主语，5个用户译名已写入注册表和日历。自然期次采用效果仍待观察，MNT-20260909-01保持in_progress。

- **Live verification:** [Pages 34345211050](https://github.com/fallw1nd/daily-game-brief/actions/runs/34345211050)成功；线上latest与当期归档逐字段一致，中英文期标题包含主语，五个指定译名均已生效。

### 2026-09-10 recurrence — MNT-20260909-01

- **Evidence:** NO.031仍有“Cosmos免费更新上线”“官方播客详谈…”等依赖主体栏的标题；packet有要求但发布端未执行。提示修改没有消除复发。
- **Bounded resolution:** 发布端统一检查已确认主体和登记别名，缺少时补全中英文标题及期标题；未知身份报错，降级标记保持，重复执行幂等。英文空新闻日历兼容不受影响。仍为in_progress，等待本期正式修订、线上校验及自然期次。
- **2026-09-12 release preparation:** 用正式 buildEdition/buildEnglishOverlay 修订 NO.031，8 条中文标题补全或统一已确认主体，14 条英文与 7 项日历通过校验；既有 factsDigest 未变，首页仍为 NO.032。修复常见地区/发售类型标签缺失导致英文整体不可用的问题。本期明确保留发布会尚未全量核验的说明，不把排队或抓取成功视为完整收录。合并/Pages 实测证据待补。
- **2026-09-12 latest search run:** [34668694333](https://github.com/fallw1nd/daily-game-brief/actions/runs/34668694333)实际检索 3 个名称，122 个留队；input 37010、output 677、缓存读取 10624，合计 48311 tokens。未采纳来源不合格的候选，包括繁中页面、百科和论坛。确认 provider 可超出单次工具次数与整轮软预算；预算仅停止未启动请求，不宣称是硬上限或单次实测降幅。进一步排除媒体域名下的论坛页面，避免把用户帖子当作独立媒体证据。

- **2026-09-19 closeout:** 发布端主体约束经过连续自然期次验证。2026-09-13至09-19的日报正文标题均明确带游戏、公司或人物主体，未再复现“Cosmos免费更新上线”式脱离主体栏不可读标题；对应期次均通过数据/英文校验并完成 Pages 部署。关闭条件满足。

## MNT-20260910-01 — 发布会合集截断、同源误对账与恢复消费缺口

- **Discovered:** 2026-09-10
- **Priority:** P1
- **Status:** in_progress
- **Evidence:** NO.031证据包30候选仅25进入编辑预算；多游戏合集未拆，原覆盖审计允许同URL匹配不同公告。真实官方HTML回放发现Nintendo日文正文在标题容器外、列表元数据误识别游戏、欧洲无链接卡片遗漏和Sony无障碍图片标题干扰。
- **Bounded resolution:** 公告身份对账、地区来源状态、独立简讯、持久有界批次及串行受限补齐；程序保护已有人工内容与原窗口。外部编辑任务只有每日两次调用，尚需实际唤醒/恢复验证，不能仅凭持久队列宣称及时补齐。
- **Close when:** 日美欧独立清单中全部实质事实对应正文或简讯，真实Direct和State of Play隔离演练通过；失败与预算不足恢复、并发人工修订通过；本期部署与后续自然期次均有证据。实现细节和剩余项见docs/SHOWCASE_RECOVERY.md。

- **2026-09-13 local bundle closeout:** 功能 head `96b28273cf539456a24022417eabe6a2fffe36c0` 在隔离 bare remote 通过有界 same-edition bundle、serial publish、partial/retry、stale-valid revalidation、main/state split-brain ack recovery、cross-edition rejection 和 feedback conflict/recovery 演练；queue fairness 的有限模拟保持 news 可消费且 showcase 最迟顺延一日。未修改 public data、固定 cron 或实际 Scheduled Task。
- **2026-09-13 residual:** 以上是代码/隔离证据，不是 live workflow、Pages/media deployment、自然两次调用或发布会独立全量 checklist 验收；真实 provider 成本、title-hint 采用和后续自然期次仍未满足 Close when，条目保持 `in_progress`。

- **2026-09-19 closeout:** 本轮确认积压并非 parser 失败，而是两个编辑槽位长期被“10:20 missing-packet wake + 11:20 Canonical”占满；截至2026-09-19，9月11/13/14/15/16/17/18/19仍有7/13/5/13/12/12/17/16个 news event identities pending。#133 已具备当期 Canonical+next-news bundle，但历史积压缺稳定消费槽。本分支改为全局只维持一个最旧 continuation lane，publisher/bundle 完成后自动激活最旧待办；10:20 若刚写 current wake，不轮询当前包，而可在同一次调用消费一个此前已 ready 的历史 continuation。保持每日两次任务、每次最多一个历史 continuation，下一自然期次需观察 pending 总量实际下降后再关闭。

- **2026-09-19 post-merge verification:** PR #135 已合并并通过完整 Verify/Pages，最旧 continuation 单一激活与 10:20 wake 后复用既有 ready backlog 的生产代码已经上线；当前仍保持 `in_progress`，只等待下一次自然 Scheduled Task / publisher 周期证明 pending event identity 总量实际下降，未提前宣称吞吐问题已关闭。

## MNT-20260910-02 — 译名候选未持久积累且来源独立性不足

- **Discovered:** 2026-09-10
- **Priority:** P2
- **Status:** resolved
- **2026-09-11 continued verification:** 隔离发布 CLI 已验证补齐 NO.031 不回退 NO.032 首页，保留原窗口、人工标题和日历。新增跨地区多条证据关联同一已发布正文测试，以及可选归档发布会字段的链接/计数一致性校验。实际定时任务管理页连接失败，仍未完成外部任务调整；不增加第三次定时调用。
- **2026-09-11 API measurement:** [真实原生搜索 34613358839](https://github.com/fallw1nd/daily-game-brief/actions/runs/34613358839)查询 4 个名称、123 个未查询保留队列；input 29478/output 1191，另有缓存读取 1792 tokens（完整合计 32461），0 个通过来源核验。服务忽略部分 max_uses 限制，现记录缓存用量并计入每轮软预算，未启动请求留队。补修最终文本带解释前缀时的 JSON 解析、商标/标点别名重复查询，以及日历译名未传入编辑包；收紧搜索来源范围。未以 HTTP 成功或预算命中代替译名采用验收。
- **Evidence:** 旧工具只查最多8个新闻主体，没有持久采用；同机构域名可被视作独立媒体，完整作品身份核验不足。实现检查另发现来源网络失败被缓存为未命中、已核验缓存未输出复用。
- **Bounded resolution:** 每次20个主体、并发2；新闻/发布会/日历/积压合并，官方简中或两家可靠独立机构打开页面核验后积累，用户名称优先；7天未命中、6小时故障缓存。补测数字续作、转载、同机构子域名、日文原名和新公告重查。
- **Close when:** 真实查询演练的每个自动采用名称有作品身份、合格来源、原文摘录与核验时间；持久队列续查及网络失败不阻断发布经运行验证，本期和自然期次采用成功且不回写旧归档。

- **2026-09-11 real-run evidence:** [隔离来源演练 34583878030](https://github.com/fallw1nd/daily-game-brief/actions/runs/34583878030)打开 Nintendo Direct 与 State of Play 官方材料，取得 173 个片段；实际调用既有 DeepSeek 搜索服务时 20 个主体全部 HTTP 402，0 个自动采用、107 个未查询保留。首次演练只检查 API key 存在而错误显示成功，现增加服务可用性结果并在 401/402/403/429 后暂停后续查询 6 小时，未执行的主体继续排队。搜索恢复需要账户计费/凭据可用，已经告知用户；维护项仍为 in_progress。[PR #121](https://github.com/fallw1nd/daily-game-brief/pull/121)保持草稿，不以抓取成功替代编辑完整性验收。

- **2026-09-11 provider follow-up:** 用户已恢复计费，并要求精简 API token。[重跑 34584336684](https://github.com/fallw1nd/daily-game-brief/actions/runs/34584336684)20 次 HTTP 成功，服务报告 input 4255/output 171/total 4426 tokens，但全部返回空候选，不能当作名称功能验收成功。进一步核对当前 DeepSeek Responses 文档，其内置搜索已不在支持列表；官方 Harness 的搜索提供器使用 Anthropic Messages `web_search_20250305`。改用同一服务/密钥的该入口，必须取得真实搜索结果块；模型独自回答空数组按服务失败处理。提示和返回字段精简、输出上限 700、关闭推理、最多 2 次搜索工具使用，记录实际用量，不以字符减幅冒充 token 成本减幅。名称成功采用及完整生产验收仍待运行证据。

### 2026-09-12 上线实测 — MNT-20260909-01 / MNT-20260910-01 / MNT-20260910-02

- [PR #121](https://github.com/fallw1nd/daily-game-brief/pull/121) 已合并 main `485b7874b29c529bba8926c66cc4dac005187d7e`；[Pages 34669200793](https://github.com/fallw1nd/daily-game-brief/actions/runs/34669200793) 的构建、部署及状态确认全部成功。合并前完整检查通过 385 项测试、32 期归档、31/32 英文可用与构建。
- 2026-09-12 15:31 北京时间，线上首页、manifest、9 月 10 日中文及英文归档均 HTTP 200；三个 JSON 与发布文件一致。首页仍指向最新期次，未因历史修订回退。
- 现有 ChatGPT“游戏圈每日简报”提示词已精简保存，继续读取 main 最新契约；未新增或改变自定义频率。UI 未展示具体双时刻，不能声称已独立核实。
- 三项继续 in_progress：尚缺发布会独立全场事实清单 100% 对账、合格自动译名采用、恢复及后续自然期次验证。API 整轮预算为软限制；实际调用仍可能超支，不报告未经测量的节省比例。

### 2026-09-12 恢复状态复发 — MNT-20260908-03

- [恢复运行 34681130435](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681130435) 使用原始 9 月 12 日 packet，但没有通过身份核验的 A 级条目；降级构稿因此拒绝发布。[事件 #122](https://github.com/fallw1nd/daily-game-brief/issues/122) 记录了失败，工作流却因 continue-on-error 显示成功。该维护项重新打开为 in_progress。
- 在日志、状态与审计上传完成后，恢复失败现在明确返回非零状态；不放宽 A 级或主体核验要求。关闭条件：回归通过，实际失败运行显示失败，后续正常恢复和部署得到核验。
- 本次另按原证据包人工式编辑 4 条媒体报道，保留 NO.033、原窗口和待核验缺口，继承 6 项日历并生成英文。未完成的候选与旧追踪不冒充已覆盖。合并和部署证据待补。

- 实际编辑补交 [34681387517](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681387517) 暴露第二层死锁：timed_out 在降级发布失败后仍永久拒绝编辑提交。新增仅手动 workflow_dispatch 明确启用的失败恢复参数，只允许 timed_out + publication.failed + 原包身份一致重新进入 submitted；仍必须通过证据、编辑、数据校验才能发布。自动定时任务没有该权限，既有成功稿不受影响。

### 2026-09-12 失败恢复与上线证据 — MNT-20260908-03

- [PR #124](https://github.com/fallw1nd/daily-game-brief/pull/124) 合并 `480f183`，386 项测试与完整检查通过；[实际失败重试 34681566096](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681566096) 在保存审计/事件后正确显示 failure，消除绿色误报。
- [正式编辑恢复 34681626704](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681626704) 成功通过原始 packet、状态、编辑、数据和英文校验，发布 NO.033（`1c675f0`）。已提交编辑稿留存在 `automation/editorial/2026-09-12-daily`，提交 `8471b15`，其他待核验项通过既有反馈流程保留。
- [媒体处理 34681676717](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681676717) 成功添加4张核验图；[最终 Pages 34681720093](https://github.com/fallw1nd/daily-game-brief/actions/runs/34681720093) 部署 `aef74d4` 成功。线上最新期为 2026-09-12-daily，中文4条、英文4条、日历6项；窗口仍为(9月11日10:10,9月12日10:10]，图片后首页数据与生产文件一致。
- 此次手动恢复成功不证明定时编辑已恢复：下一自然期次的双次调用和无人工介入发布仍待核验，继续 in_progress。发布会全量验收、合格译名自动采用亦未完成，不能以本次4条补发替代验收。

- **2026-09-19 closeout:** 持久译名队列已真实运行：`automation/ledger/title-lookups.json` 已有持久 records/pending；`Well Dweller` 的自动采用记录含作品身份、两个独立来源、原文摘录和 `checkedAt`，随后注册表写入 automated_verified 并在下一自然期次采用。同期 `not-found`/`error` 查询没有阻断2026-09-18/19发布，也未自动回写旧归档。关闭条件满足。

## MNT-20260912-01 — 陈旧入口规则与重复验证增加上下文和操作成本

- **Priority / status:** P2 / in_progress.
- **Evidence:** 工作区根 AGENTS 仍强制 gpt-taste，生产已使用 ReadingApp；媒体补充提示仍要求追加早晚任务；编辑契约对发布会和英文修复顺序存在冲突；每次 push 全量检查会重复验证纯日志更新。
- **Resolution:** 按官方 Astra guidance 和 Eric Provencher 实践建议精简入口、按需读资料、复用有效校验，修正旧文档和路由，保留生产安全边界。当时的详细审查已由 PR #125 与本条验证记录留档；一次性审查文档后续已从生产文档目录移除。
- **Close criteria:** 契约回归和完整检查通过，生产分支更新；后续自然编辑任务验证选择顺序与完整提交，记录实际调用成本后再关闭。文档缩短不等于已证明费用下降。
- **Verification:** `npm run check` passed: 78 test files / 386 tests, 33 archives, locale validation, typecheck and production build. No public data or scheduler configuration changed; natural-run and cost evidence remain pending.
- **Publication:** [PR #125](https://github.com/fallw1nd/daily-game-brief/pull/125) merged to main as `8a74760`; [Verify 34682716468](https://github.com/fallw1nd/daily-game-brief/actions/runs/34682716468) and [Verify 34682704339](https://github.com/fallw1nd/daily-game-brief/actions/runs/34682704339) passed. This evidence-only follow-up reuses those checks; status remains in_progress pending the stated natural-run criteria.

- **2026-09-13 local optimization closeout:** 在功能 head `96b28273cf539456a24022417eabe6a2fffe36c0` 上加入同 edition bundle 的 identity/state/feedback 事务、显式 partial result、queue fairness 与 24 个文件的回归/演练覆盖；当时的验收细节保留在 PR #133、对应 Actions 与本维护日志中；一次性验收文档后续已从生产文档目录移除。本地完整检查通过后仍不改变本条 status：没有 live workflow/deploy、实际 scheduler 配置、provider cost 或自然运行证据，文档精简和字符边界不等于费用下降。

- **2026-09-19 closeout:** 实际调度器已独立回读：唯一启用长期任务 `6a86ccc265fc8191a6c72a6bab1cdcea` 为 Asia/Shanghai 精确10:20与11:20，旧 PM 任务禁用；2026-09-13至19多期自然提交验证当前选择顺序与完整提交可工作。功能/调度验收已满足，唯一剩余关闭条件是“实际调用成本/usage”测量；当前 Automations 接口不暴露每次 Scheduled Task token/费用，因此不能伪造成本下降结论，继续 in_progress 仅等待可获得的真实 usage 证据。

## MNT-20260912-02 — 历史降级稿正式修订被跳过且重新抓取丢失旧证据

- **Priority / status:** P1 / resolved.
- **Evidence:** NO.032仍为7条自动事实清单；publisher只对showcase历史补齐选择目标归档，普通历史修订返回already-exists。重新抓取34686454386未保留原已刊Layton报道。
- **Resolution:** 所有已授权历史修订选择目标归档并保留latest；显式revision wake可固定到本期历史已ack的packet SHA，经窗口、状态及原有校验后由GitHub重新ack，避免来源列表漂移。
- **Close criteria:** 跨期/未ack/已消费packet回归通过；NO.032原7条正式中英文稿发布，latest仍为NO.033，期号窗口与其他归档不变，Pages实际验证。

- **Verified 2026-09-12:** [PR #126](https://github.com/fallw1nd/daily-game-brief/pull/126) merged as `1b7b350`; 389 tests, 33 archives, locale checks and build passed. Real isolated publication preserved all 7 original entry IDs, 6 calendar items, issue/window, latest.json and other archives; both languages passed validation.
- **Production:** [Pinned evidence 34686744599](https://github.com/fallw1nd/daily-game-brief/actions/runs/34686744599) restored original acknowledged blob `a7f9035`; [trusted publication 34686797086](https://github.com/fallw1nd/daily-game-brief/actions/runs/34686797086) published `eddc154`; [Pages 34686853796](https://github.com/fallw1nd/daily-game-brief/actions/runs/34686853796) and [media 34686854912](https://github.com/fallw1nd/daily-game-brief/actions/runs/34686854912) succeeded. Live Chinese/English NO.032 returned HTTP 200 with 7 formal entries and no fallback headlines; latest remains NO.033. Broader showcase coverage work remains separately open.

## MNT-20260917-01 — bundle handoff/recovery hardening and overlong archive-title validation

- **Priority / status:** P1 / resolved.
- **Evidence:** The Sep16 publication run [35051724442](https://github.com/fallw1nd/daily-game-brief/actions/runs/35051724442) validated the editorial submission but `npm run validate:data` rejected its 41-character `archiveTitle` (`日报｜《Wo Long 2: Wings of Ember》定档2027年3月4日`). Submission validation only checked the period prefix, leaving durable editorial state `valid` while publication remained pending; the observed deployment was `c971636` / run `35072647135`, so this is recorded as a state/publication split rather than a successful release.
- **Bounded resolution in this candidate:** Reuse the shared 8–40 Unicode-character archive-title rule during editorial submission validation so the workflow records `editorial-invalid` before publication and leaves a targeted, repairable packet. Same-edition news continuation reuse now requires a confirmed same fact (shared fact digest plus event identity or exact copy), while independent facts omit `existingEntryId`. Bundle feedback carries the durable publication timestamp and decision identity, protecting later same-edition manual decisions and making replay idempotent.
- **Recovery scope:** The trusted handoff writes a real `bundle-plan.json` beside packet batches and persists it with `automation/state`; Initial Canonical plus next-news plans are rechecked; absent/stale plans and later continuations use single inbox, without a claim of automatic plan regeneration. Queue order remains the fairness authority, showcase start/replay is covered, and the SLA watchdog scans due queues across editions with one bounded refresh/activation instead of filtering only the current day. Older editorial branches must use the existing single-inbox publisher path until the bundle workflow is present on both trusted `main` and the target editorial branch.
- **Measured evidence:** `git ls-remote origin refs/heads/main` was `c9716360aa1d36beb97f531f9d1b82567ccec8b4` before this candidate's follow-up merge. On automation/state `4d92f091f4f081e5e0f0b0882b902bb736c266fe`, the real 2026-09-15 packet measured raw JSON 177,272 chars, compact JSON 128,376, `editorialInput.budget.usedInputChars=117,897` / `maxInputChars=120,000`, 17 packages and 94 tracking items; it is valid under the provider-input budget despite the larger transport envelope. Four older queues (Sep11/13/14/15) were read without mutation and contained 7/13/5/13 pending news event identities; no plan file was required for the read-only compatibility path.
- **Close when:** Astra accepts the candidate, it is merged without altering the fixed-window/publication contract, Sep16 is repaired through the trusted publisher, and live Actions/Pages confirm no recurrence. Showcase full-source completeness, natural two-pass scheduling, provider cost, title-hint adoption and cross-platform calendar coverage remain separate open criteria; this entry does not claim those validations.

- **2026-09-19 reviewed scope:** Synced production 69ba3b4; Sep16 formal repair acaf72d already exists. Initial Canonical + next news only; later continuations remain single inbox. The old four-slot/day simulation is not a release guarantee. Shared archive-title validation and build-failure acknowledgement passed npm run check (83 files / 419 tests / 40 bilingual archives); feedback conflict recovery preserved all six concurrent files. Full-source completeness and measured cost remain open; release evidence is retained in PR #133, its Actions runs, and this maintenance ledger.

- **2026-09-19 closeout:** PR #133 已合并 main（b7fbcdc），Verify 35439433649 成功；2026-09-16 正式稿已由 trusted publisher 以 acaf72d 修复并完成 media/Pages 35197448570；共享 archiveTitle 校验、build failure acknowledgement 与 bundle recovery 均已进入生产。该条自身 Close when 全部满足；发布会完整性、自然吞吐、成本等继续由各自维护项追踪。

## MNT-20260922-01 — 证据 readiness 过度保守导致可信单源新闻滞留待复核

- **Discovered:** 2026-09-22
- **Priority / status:** P1 / in_progress.
- **Evidence:** 2026-09-22 Daily continuation 中，多条已打开的 IGN、Gematsu、AUTOMATON、4Gamer 等注册媒体报道被 packet 统一标为 `needs-more-evidence`；同一实现还把单一官方一手标为 `needs-independent-report`。这与现行 Canonical contract 不一致：`official` 本来只要求一手来源，`media_report` 也从未要求两家媒体。实际编辑因此把一批主体和事实均清楚的内容错误送入 `needs_review`。另有来源在 RSS/列表阶段已经用精确 `publishedAt` 判定为 `timeRelation:"window"`，但打开正文后若模板不暴露时间，`build-evidence` 会丢弃该 listing timestamp，使边界日候选再次被迫待核。
- **Bounded resolution:** readiness 改为描述证据组成而不是发布结论：`primary-plus-independent`、`primary-only`、`two-media-no-primary`、`single-media`、`discovery-only`、`no-opened-evidence`。单一注册 media 在主体、窗口和核心事实清楚时允许以 `media_report` 发布；明确转述可识别官方公告/采访/发言时允许 `media_relay_official`；只有 `multi_source_verified` 继续要求两家独立可靠来源。可信未确认内容仍可按 `rumors + unconfirmed + tracking` 发布。仅主体身份未解、事实冲突、固定窗口无法证明、动态聚合数据缺少必要快照等实质阻塞使用 `needs_review`。证据构建优先正文 metadata/可见时间，在正文缺失时保留同一来源 RSS/feed 的原始发布时间作为窗口证据。
- **Safety boundaries retained:** 不改变 Daily 固定窗口、`requires_subject_identity`、`official` 一手要求、`multi_source_verified` 独立性要求、传闻不确定性标记、动态聚合数据快照要求或 trusted publisher 校验。没有修改历史 archive。
- **Close when:** 新 readiness/时间回退回归通过，完整 `npm run check` 通过并合并 main；Pages 成功；至少一个后续自然 Daily packet 证明可信单一媒体不再仅因来源数量进入 `needs_review`，同时固定窗口和主体 gate 无回退。

## MNT-20260922-02 — 生产文档与实际 Daily 运行状态长期漂移

- **Discovered:** 2026-09-22
- **Priority / status:** P1 / resolved.
- **Evidence:** 实际调度器只有一个启用的“游戏圈每日简报”，Asia/Shanghai 每日 10:20/11:20；仓库却仍同时保留 precutover、两个 Scheduled Tasks、10:20/17:10、旧媒体恢复、迁移 rollback 与一次性 Astra/System/Optimization 验收文档。README 还把一次性 SYSTEM_REVIEW 当成入口。核心规则在 AGENTS、SCHEDULED_TASK_PROMPT、AUTOMATION_ARCHITECTURE、DATA_PIPELINE 与多份历史文档重复，增加模型上下文和维护漂移风险。
- **Bounded resolution:** 将生产文档收敛到当前 Daily 架构；README 明确现行入口；AGENTS 只保留仓库级边界；Scheduled Task prompt 只保留编排契约；AUTOMATION_ARCHITECTURE/Data Pipeline 分别成为状态/职责和数据/证据权威；媒体、日历、发布会各自只保留当前专项规则。删除已完成的 Daily migration、Astra/System review、Optimization plan/acceptance、旧 media addendum 与重复 revision note；保留历史事实于本维护日志和 PR/Actions。AM/PM 代码与 workflow_dispatch 入口只在仍承担历史恢复/修订兼容时保留，不作为当前 cadence。
- **Test cleanup:** 将 `daily-edition-precutover.test.mjs` 改为生产语义命名，并收紧 Scheduled Task 文本测试为关键边界而非逐句复制文档；重复 revision-note 文档测试随已合并规则一并移除。
- **Close when:** 完整 `npm run check` 通过，PR 合并 main，Pages 成功；实际启用 Scheduled Task prompt 同步为精简 bootstrap 且保持原 10:20/11:20 schedule 与 enabled 状态不变。
- **2026-09-22 closeout:** PR #161 合并为 `ae4fc34`。Verify [35756273011](https://github.com/fallw1nd/daily-game-brief/actions/runs/35756273011) 通过：83 个测试文件 / 418 项测试、43 期 Canonical 校验、英文基础设施校验和生产构建全部成功；合并后 Pages [35756425578](https://github.com/fallw1nd/daily-game-brief/actions/runs/35756425578) 成功。实际启用任务 `6a86ccc265fc8191a6c72a6bab1cdcea` 已改为精简 bootstrap，仍为 `enabled=true`，Asia/Shanghai 10:20/11:20 两次调用；旧 PM 与一次性历史任务继续保持 disabled。关闭条件全部满足。

## MNT-20260930-03 — Cover source page can verify the wrong game through a misleading URL slug

- **Discovered:** 2026-09-30
- **Priority / status:** P1 / resolved.
- **Evidence:** The current `upcoming-end-of-abyss` cover was marked verified from Steam app 1966720 using an `End_of_Abyss` URL slug, but the opened Steam product is Lethal Company; the existing local image visibly contains the Lethal Company logo. Existing cover processing skips verified covers; the old web-search gate also accepted titles found in page descriptions or URL text, and non-search/catalog pages bypassed subject matching.
- **Risk:** A URL slug, description mention, or unverified catalog source can attach artwork for a different product to a release-calendar record. Revalidating every historical cover on normal runs would add requests and disturb previously verified editorial media.
- **Bounded resolution:** Require opened cover-page product title metadata to exactly match the record title or registered title alias for every HTML source. Keep existing covers untouched by default. Add a manual exact-edition/single-record revalidation path: only a confirmed product-title mismatch removes that record's cover and retries its ordinary sources; fetch failures or ambiguous pages retain it. Do not scan or rewrite the archive, edit data/media manually, or alter editorial image behavior.
- **Implementation batch:** Offline resolver and workflow tests pass (2 Vitest files / 13 tests), including Steam app-name priority, 200 interstitial/error pages, metadata conflicts, and bounded replacement; `git diff --check` is clean. This records implementation evidence only, pending the primary review/replay.
- **Close when:** Offline fixed-page fixtures exercise the real resolver and single-record recovery path; relevant Vitest suites pass; the primary reviewer completes full checks/review/replay. This implementation batch does not claim acceptance or deployment.


- **2026-09-30 primary closeout:** [PR #180](https://github.com/fallw1nd/daily-game-brief/pull/180) merged as `dc704ce`; the primary reviewer independently ran the full check (98 test files / 547 tests, 48 archive/locale validations and build). [Verify 36672885504](https://github.com/fallw1nd/daily-game-brief/actions/runs/36672885504) passed. [Single-record media repair 36673168035](https://github.com/fallw1nd/daily-game-brief/actions/runs/36673168035) replaced only the Sep29 End of Abyss cover with its opened PlayStation official product artwork; the actual image was visually checked. [Pages 36673269942](https://github.com/fallw1nd/daily-game-brief/actions/runs/36673269942) deployed `4b181774`, and live Canonical confirmed the corrected provenance. The Sep26 archive/file was not rewritten.

## MNT-20260930-02 — Daily degraded fallback 将 discovery 自动写入 Canonical 日历

- **Discovered:** 2026-09-30
- **Priority / status:** P0 / resolved.
- **Evidence:** `scripts/lib/degraded-decision.mjs` treated `knownTitle` or `crossSource` plus an official-looking domain and one unique date as sufficient to publish a calendar item. The source aggregator can combine platform observations while the selected official detail supports only one store/platform: the Sep 29 RetroSpace candidate had PC and Xbox in its merged platform list but only Steam as the stored source; MXGP26 had Xbox and PC in its merged list while the Xbox detail supported only Series X|S.
- **Risk:** A Daily outage fallback can bypass final official detail verification and publish unsupported platform, product, date, region, or release-type claims to Canonical. This is distinct from calendar-disappeared: existing verified baseline entries must remain and expire through the publisher's rolling 15-day filter.
- **Bounded resolution:** Remove degraded calendar auto-adoption. Daily degraded output keeps `upcoming:[]`, `removeUpcomingIds:[]`, and `upcomingMode:"inherit_and_patch"`; it preserves the verified Canonical baseline while the publisher naturally removes out-of-window items. State that calendar-only final official detail verification is deferred. Do not treat known-title hints as evidence or add automatic-verification fields. Preserve historical AM/PM behavior and all news fallback gates.
- **Close when:** tests prove plausible official-looking, conflicting, and spoofed candidates cannot enter Canonical; the real publisher integration preserves in-window verified baseline entries, naturally expires old ones, and still publishes eligible fallback news; all relevant Vitest suites and full `npm run check` pass on the final implementation. No deployment or natural-run claim is made by this local change.



- **2026-09-30 primary closeout:** [PR #179](https://github.com/fallw1nd/daily-game-brief/pull/179) merged as `9358533`; full check passed (97 files / 536 tests). The exact original Sep29 packet replay retained the same three fallback news decisions while removing all five unverified calendar auto-additions; baseline expiry/preservation integration passed. [Verify 36667899600](https://github.com/fallw1nd/daily-game-brief/actions/runs/36667899600) and [Pages 36668076090](https://github.com/fallw1nd/daily-game-brief/actions/runs/36668076090) succeeded. [Trusted Sep29 revision 36672439605](https://github.com/fallw1nd/daily-game-brief/actions/runs/36672439605) independently formalized 23 packet-bound news entries and 20 officially reviewed regional/platform calendar rows, including split products and removal of the out-of-window Rayman date; issue 48 and its fixed window remain unchanged.

## MNT-20260930-01 — Calendar discovery duplicates and packet omission

- **Status:** Implemented, independently reviewed, merged and deployed; awaiting natural Daily observation. This is independent of the resolved calendar-disappeared incident.
- **Evidence:** Fixed natural Daily artifacts from September 18, 19 and 21 contained 44/43/43 packet rows but only 30/24/24 normalized editorial tasks. Report-stage cap omissions on September 19/21 are 101/36 with unknown upstream units. Full provenance and limitations are in RELEASE_CALENDAR_REPLAY.md.
- **Resolution:** Retain scoped source observations while merging identities; prioritize conflicts and platform opportunities; compact named packet fields; parse explicit PS article date leads; maintain a calendar-only health ledger and bounded official RSS fallback. Six base probes remain mandatory, with at most two extra one-page requests and concurrency two.
- **Validation:** Fixed replay restores every selected observation, fits 37/33/33 tasks within the unchanged 24,000-character budget, and does not claim recovered upstream omissions or improved live recall. Rolling regressions cover expiry, advance, postponement, explicit cancellation and platform/type patches.
- **Close when:** Full check and Verify pass, changes merge and Pages deploys, then a natural Daily confirms per-platform opportunities, separate cap/budget omissions, bounded fallback requests and usable primary-verification leads. Public schema/archive, issue/window and Scheduled Task count/times remain unchanged.

- **2026-09-30 verification update:** PR #177 is merged and deployed. The primary reviewer reran all three immutable replay samples after the follow-up fixes and reproduced 37/33/33 tasks under the same 24,000-character limit, with selected observations round-tripping. No natural-run recall gain or recovery of the unknown report-stage omissions is claimed; this item remains open for those observations.

## MNT-20260930-04 — Scheduled Task durable reads need an explicit Git ref

- **Discovered:** 2026-09-30, from the primary window's read-only review of the “游戏圈每日简报” conversation (`6ab5da80-8c94-83e8-a57b-47d01235c557`) and GitHub `fetch_file` results.
- **Evidence:** The 2026-09-25 automatic-run transcript says it looked for `automation/state` and `automation/status/<edition>.json` on `main`, got `404`, and therefore did not write a wake/inbox. The primary window independently reproduced the ref difference for `automation/status/2026-09-25-daily.json`: `ref=main` returned `404`; `ref=automation/state` returned the status with `packet.ready` and blob SHA `92e305eb3f23512d423b02368bc67f52a4410673`. The current `main` is `f91aa5e8878acf0051808d52c858d93b939e1aaf`.
- **Sep29 offline replay evidence:** Using the actual pre-10:20 state commit `7f5ef6f9f5c87ca737e95680d66e421d7029eaa3` (`2026-09-28T10:09:05Z`), pre-10:20 `main` `7473f25db52c16017ac2b518ad0a2d3fc71fe4ff`, and replay time `2026-09-29T02:20:00Z`, `resolveDueEdition(period:"daily", purpose:"editorial")` examined 30 status files and returned `2026-09-29-daily` / `liveness-wake` with `packetBlobSha:null`. Artifact: `D:/Tool/Codex/artifacts/second-publish-20260930/sep29-historical-liveness-replay.json`. This confirms the existing route resolves under the correct ref; it does not prove an external task call occurred.
- **Bounded documentation change:** The Scheduled Task contract now directs contract/docs/Canonical reads to `main`, durable status and existing authorized batch/queue reads to explicit `ref=automation/state`, and packet reads to the exact acknowledged blob SHA. It clarifies that `automation/state` is a branch, not a path, and that only a failure on the explicitly selected ref may enter existing failure handling. No packet identity, gate, state contract, scheduler setting, or workflow changed.
- **Evidence boundary:** Sep29 durable state was read, but no Sep29 Scheduled Task execution record or actual enabled-task execution-panel evidence was available. The Sep25 transcript, ref comparison, and offline replay do not establish whether the external Sep29 task ran or its direct cause. This entry records a documentation correction, not a claim that the production root cause is fully repaired.
- **Status:** in_progress — documentation implemented; runtime verification pending actual Sep29 Scheduled Task execution evidence and the enabled-task execution panel. The primary window has been asked to provide this evidence.
- **Verification:** The requested focused existing Vitest suites passed (3 files / 12 tests) and `git diff --check` passed. Docs-only changes reuse previously passing full-check evidence; main-window PR CI remains responsible for its own validation.


### 2026-10-01：受信历史缺刊补刊

9月28日 fallback 失败后，后续期次已占用编号，普通恢复会回退首页。新增显式用户授权的历史插入模式，固定下一未占用编号与当前 latest，保持原 packet/window 和既有 archive，隔离旧稿 ledger feedback。日期排序与编号分配顺序分离；正常定时流程和直接恢复边界不变。


## 2026-10-02 — Degraded continuation preserves published identities

An additive news continuation on the October 2 automatic fact list removed the four existing placeholders while retaining their lead ID. Preserve all published entries whenever the immutable continuation requests preservePublished; only the separately authorized formal revision replaces or removes degraded placeholders. Regression coverage checks retained content, lead, title, and issue identity.

## 2026-10-02 — Exact coverage and monotonic operational receipts

- **Status:** implementation verified locally; production and natural-run acceptance pending.
- A shared subject/source URL no longer proves news coverage. New publisher entries retain their event key; legacy matches require identical headlines and sources. Publication audits bind explicit exclusions/review decisions to the committed editorial digest and save an Actions receipt.
- Deployment acknowledgements ignore ancestor commits and cancelled runs; a late failure cannot replace success for the same commit. Missing Git ancestry fails visibly.
- A stranded news batch is reconciled only when every event has an include/exclude with a reason, matching edition and committed decision digest, after activation. Otherwise it remains visible for repair.
- Incident lookup now requires the exact title/edition after GitHub search, preventing neighboring dates from being commented on or closed.
- Validation: full `npm run check`, 101 files / 568 tests, canonical/locale validation and production build passed. These fixes do not establish scheduler punctuality or calendar review completeness.

## 2026-10-02 — Calendar work preservation and same-invocation delivery

- **Status:** implementation verification in progress; natural cloud task execution remains unverified.
- Preserve every parsed, deduplicated calendar candidate before the report cap and every review link in bounded, SHA-pinned pages. The 24,000-character inline discovery remains a preview. New Daily submissions account for all page identities and four platform families as reviewed or explicitly deferred; fallback marks all deferred and cannot promote discovery into verified calendar facts.
- The cloud editorial contract now waits up to ten minutes after its exact liveness wake, consumes the ready packet in the same invocation, and observes its submission receipt with a separate bound. It repairs one invalid submission, while respecting packet, concurrent submission and GitHub ownership. No runtime activation is claimed from this document.
- Publisher construction errors now return their bounded diagnostics to the same submission as editorial-invalid instead of leaving it valid and retrying unchanged input. Infrastructure/check failures remain workflow failures rather than guessed editorial defects.
- Full check passed before final explanatory additions; final full check and production receipts are required below. No archive or issue/window identity is changed.

- **2026-10-02 validation:** final full check passed: 103 test files / 571 tests, Canonical and English validation, and production build. Integration executes the real handoff builder and verifies that a candidate omitted from the inline preview is preserved in the emitted SHA-pinned page. Fallback and exact-page/platform receipt rejection are covered. Production/natural-run evidence remains separately required.

## 2026-10-03 — Reader continuity and loading stability

- Reproduced search context loss after opening a result, keyboard focus obscured by an open settings panel, and initial footer displacement (390px lab CLS about 0.177).
- Search URL/history persistence, focus-leave dismissal and stable loading space address these failures. Archive search is deferred until needed. Reading navigation and calendar evidence are more discoverable without changing content or publication behavior.
- Local verification: full check passed with 573 tests, 20 responsive browser combinations, search/back/refresh, focus, error recovery and evidence disclosure; local CLS approximately 0.0011. Production deployment evidence is recorded in the associated PR and local acceptance artifacts.

## 2026-10-19 — Archive naming evidence and repeated localization

- Review-stage audit found unavailable names with official Chinese evidence, weak historical naming citations, and repeated translated suffixes in existing Chinese copy.
- The user authorized a pre-launch name-only review, including explicitly labeled assistant fallback after official/common-name lookup. Local review adds the minimal provisional status and prepares evidence-linked, exact-field revisions; no publication or automatic translation workflow is implied.
- Scope, invariants and verification are recorded in `NAME_AUDIT_2026-10-19.md`. Historical topic-key identity problems remain separate from naming corrections.

### 2026-10-19 — Chinese-name audit local review completed

Applied 5,629 scoped presentation edits to 70 archives on the review branch; no key/ID/fact migration or publication. Reconciled 855 researched decisions across 878 existing keys, including explicit assistant-provisional status and intentional original brands. Updated 61 English overlay digest pairs only, regenerated latest/manifest mirrors, and retained source spelling/identity exceptions for separate review. `npm run check` passed 105 files / 591 tests plus archive/locales validation and build. Separate invariants confirm all shared facts and English prose preserved. Two overlong archive headings use concise 暂译 labels while originals remain in the article. See `NAME_AUDIT_2026-10-19.md` and the standalone evidence package.

## 2026-10-20 — Bind automatic title evidence to complete bilingual labels

- **Reproduced:** A Simplified Chinese Steam page containing `示例二（Example II）` classified as official evidence for the base title `Example`; candidate validation then persisted the sequel's Chinese name under the base key. The same substring/proximity check accepted edition subtitles and nearby unrelated titles.
- **Local fix:** Compare both complete names in explicit bilingual title labels or standalone bilingual lines, retaining normalized punctuation/case/width matching. Do not infer identity from a 1,000-character proximity window or a suffix blacklist. Existing source-family, locale, reprint, user-name and conflict protections remain unchanged; existing registered aliases remain preserved during adoption.
- **Verification:** Regression tests exercise classification through candidate validation and in-memory registry adoption, rejecting sequels, editions, Unicode extensions and unrelated nearby names while accepting complete exact identities. Positive source fixtures now contain explicit bilingual evidence instead of appending an unrelated English name.
- **Boundary:** Ambiguous prose-only evidence is intentionally left unadopted. No new title registry data, archive, schema, publishing flow, or production state is changed. This is a local patch pending review, not a deployment or a historical naming repair.

- **Final local validation:** `npm run check` passed: 108 test files / 669 tests, Canonical and English locale validation for 71 editions, and production build. One prior aggregate attempt hit an unchanged ReadingApp test timeout; its isolated recheck and the unchanged full retry passed. No timeout configuration or unrelated frontend code was changed.

## 2026-10-20 — Successful Pages deployments own their receipts

- **Reproduced:** The exact-edition dispatch could be cancelled/replaced by a main push, while successful push and empty-edition dispatch deployments never acknowledged durable state. Publication replay could also stamp a new SHA into a still-deployed lane without a corresponding success transition.
- **Local fix:** Keep global Pages serialization and the noon release gate, stop cancelling running releases, and reconcile successful deployments against their immutable manifest/archives plus fresh trusted state. A bounded atomic retry selects only requested/latest or outstanding committed editions, checks publication ancestry, preserves newer receipts, and never creates missing states. Failure receipts remain exact-edition-only.
- **Boundary:** No Canonical/archive, cadence, issue/window identity, state schema, or historical publication is changed. Focused regression verification and production acceptance are recorded separately; this entry is not proof of deployment.

## 2026-10-20 — Isolate reader content from optional navigation failures

- **Reproduced:** ReadingApp required manifest and latest to finish together, hiding usable latest content when navigation failed and blocking historical deep links on an unrelated latest request. Fetch headers and JSON body reads had no deadline, and a valid archive for the wrong edition was accepted.
- **Local fix:** Load the requested edition independently, derive historical paths only from valid calendar-date edition IDs, and reject mismatched archive identities. Optional navigation and search have isolated retries; missing navigation no longer implies first/latest boundaries or an endless calendar load. Shared JSON requests have a 15-second full-body deadline and clean up cancellation listeners/timers; URL/language changes cannot reveal stale content.
- **Verification:** Actual React network/retry tests cover manifest failure/hang, archive independence, stalled headers/body, retry isolation, history/language changes, injected fixtures, wrong IDs, English safety rejection, and unmount cancellation. Loader fake-timer tests cover success/error/abort/deadline cleanup. Existing reader structure, English digest/projection gates, and 10-second slow-loading notice remain unchanged.
- **Boundary:** No dependencies, lazy-module loading, visual redesign, content data, archive revisions, or publication behavior are changed. Production verification remains separate.

### 2026-10-20 — Preserve semantic symbols in title evidence

Independent review found complete bilingual labels still collapsed different names because identity normalization removed every Unicode punctuation/symbol character: `《忍者》（N）` could validate and persist a name for `N++`. Preserve meaningful symbols and punctuation, including `+`, `#`, `!`, `?`, `&` and `×`; only normalize explicit typographic quote/dash equivalents, case/width/whitespace, and decorative trademark/copyright glyphs. Remove trademark glyphs before compatibility normalization expands `™` into letters. Regression coverage checks classification through adoption, both sides of the bilingual pair, exact plain-line matching, semantic-symbol positives and retained decorative/typographic positives. No registry, archive, schema, workflow or other data changes. Focused checks and final integrated verification are recorded separately.

## 2026-10-20 — Integrated reliability release verification

- Scope: complete title identity (including semantic symbols), Canonical-bound locale repair, successful-deployment receipt reconciliation, and independent bounded reader recovery. The fixes remain separate reversible commits. No historical data, title registry, dependencies, Daily cutoff/noon gate, issue numbers, or schedules changed.
- Final local `npm run check` passed on the integrated implementation: 111 test files / 761 tests, 71 archive and English infrastructure validations, typecheck, and production build. Fresh lockfile installation used Node 24; CI's Node 22 verification and live release acceptance remain required before completion.
- Independent review passed 215 focused tests across 13 files. The review's semantic-symbol collision and injected-fixture loading findings were corrected and rechecked; no remaining blocker was identified.
- The optional legacy `optimization-cli-smoke.mjs` remains unsuitable as a current aggregate gate: its hardcoded September 12 queue fixture fails the existing same-current-edition guard before reaching locale repair when the repository's latest edition is October 20. The new isolated locale CLI regression covers validation/build races, retry rejection, and byte preservation directly. No unrelated queue contract was relaxed to make this old harness pass.
- This record is pre-publication validation, not a claim of successful production deployment. Production acceptance must use the exact merged commit's CI, deployment logs/receipt and live asset checks.

## 2026-10-23 — Preserve semantic calendar release identity

- Reproduced: ID-only publication retained old-slug and store-ID aliases for the same product. Five captured 10/19 and 10/22 duplicate groups include a trademark variant and overlapping ANOMALITH platform coverage; title-key-only media reuse could also cross product scope.
- Fix: exact recognized primary single-product URL plus original-name, date/region/type and overlapping-platform checks; retain stable published identity, stronger existing naming and verified media. English alias presentations resolve to the retained ID. No generic roundup-URL/title fuzzy deduplication and no automatic historical archive writes.
- Verification: fixed regression snapshots plus negative scope/edition/bundle/roundup/date cases, publisher integration and English identity tests. Full check and production acceptance are recorded separately; this entry does not claim deployment.

## 2026-10-23 — Preserve news and naming identity during repeated publication

- Exact continuation replay now reuses the existing story ID only when normalized body, subject, time, source set and factual scope agree. New exact duplicates are rejected; unrelated same-game stories remain separate. Only an explicitly authorized manual revision can coalesce byte-equivalent historical factual projections, preserving the lead/first stable ID; automatic continuations cannot delete historical news.
- Registry keys cannot silently rename a conflicting original subject. Already-translated name annotations are protected against recursive RTA/RS4/C64 expansion. Opened, corroborated company-formation evidence can supersede incidental creator-resume game names without changing event identity or time.
- Independent review exercised every registry entry for idempotency and found two calendar edge cases, both fixed before release: cross-product same-ID media/name inheritance and narrow English labels masking broader platform coverage. This record describes implementation, not deployment; final publication receipts are recorded in the release report.

## 2026-10-23 · Latest release-calendar focus view

- The latest edition defaults to releases with sufficient interest evidence from the shared calendar-importance policy. A visible button restores every recorded release plan; archive editions retain their original lists. Selection is not a quality score or a claim of complete release coverage.
- Generate the compact, ignored `src/generated/calendar-focus.json` before dev, typecheck, tests and build. Only its exact latest-edition identity snapshot and selected IDs reach the client; historical editions are read at build time only. Regenerate after same-edition publication revisions.
- Missing, partial, malformed or stale selection metadata fails open to all recorded plans, with an explicit availability notice. Identity binding includes item ID, date, canonical title, platforms and source URL/kind. Localized presentation fields are excluded so validated English projections share the same selection.
- Coverage is intentionally conservative: games absent from recent substantive reporting may not be selected. No hard display cap, forced quota, paid API, persistent tracking, or changes to Canonical schemas were introduced.

## 2026-10-23 — Repair two proven historical generated image descriptions

- The September 2 `news-0` and `news-2` images retained generated degraded-headline descriptions after editorial recovery in `4f9ac246`. Their original generated values are proven by `d1468b45`; name normalization in `448fb0a2` explains the current exact strings. The September 3 fix `d86ebb10` already synchronizes newly revised exact generated descriptions, but cannot retrospectively identify these stale values.
- The existing media-enrichment workflow now recognizes only these two edition/entry/subject/source/image/exact-alt bindings before its existing-image early return. It derives the replacement from the current headline using the shared generator. Custom descriptions, covers, assets, sources and event facts remain unchanged. No new request, schema, permission or publication lane is introduced.
- Dry runs report candidates without mutation or writes; applying twice is a no-op on the second pass. Regression fixtures cover both historical records, altered bindings and custom descriptions. This records implementation, not production repair or deployment.

## 2026-10-23 04:38 Asia/Shanghai — Historical audit acceptance

The following records describe acceptance of the October 22/23 audit at 2026-10-23 04:38 China time (2026-10-22 20:38 UTC). Counts and the word “latest” in this snapshot refer to the October 22 Daily, issue 073, not the subsequently published October 23 Daily, issue 074. This documentation-only entry is being appended after that acceptance; it does not rerun publication or change current content.

### 2026-10-23 — Complete second publication and isolate manual revision state

- An explicit manual repair was blocked when an unconsumed calendar continuation was already open. The state transaction now permits takeover only for a ready, SHA-bound news/calendar packet with no editorial submission or publication commit. It atomically requeues the exact active batch, preserves immutable page identities, review receipts, retry history and previous publication, and resumes ordinary queue work after the repair. Consumed, failed, collecting or mismatched work remains rejected.
- Sparse historical overlays preserved public stories but incorrectly replayed omitted decisions into the current global ledger. All trusted manual overlays, including latest-edition repairs and committed-digest replays, now skip that feedback. Ordinary first publications and older/latest continuations retain their normal inclusion, exclusion and tracking behavior; targeted queue advancement remains independent. Manual cosmetic repair is not a new global tracking verdict.
- The bounded recovery restored exactly 26 unintended September 16/20 event mutations at state commit `2d40857246a3bda90abbfeefe61a202a3cbdf887`. The full ledger matched the independently expected blob `ff25eecbb3e5f50cbb98916c7564a47cb3d1e872`; all other events, both intended target corrections, five newly included stories and one explicit unresolved tracking item were preserved. Subsequent manual publications left that blob unchanged. The automatic incident hook was then removed in `3c0b48f4a6bd9efcfefa58dd107aa341aa6cd5fe`; fixed helpers/tests remain reproducible, but routine publication no longer reads incident snapshots.
- Real workflow validation exposed a cold-start import dependency: manual authorization ran before `npm ci` but transitively loaded `jsdom` through queue presentation code. Queue validation and takeover were moved unchanged to a dependency-free helper in `72f6c78873d4476d5ca5d9a14080a4878be31c83`. Isolated source copies without `node_modules` reproduced the former failure and passed takeover/replay/rejection cases after the fix. Neither failed attempt partially wrote durable state.

### 2026-10-23 — Finish historical content, media and locale acceptance

- Ten selected secondary publications added five news stories and 105 calendar records, with 19 calendar corrections and four duplicate calendar removals in October 22. Separate exact historical repairs removed two duplicate September 20 stories, corrected September 16's placeholder-time explanation, repaired October 15's Crash Keys subject identity, removed October 16's repeated title prefix, and merged one exact October 19 calendar duplicate while retaining its stable ID, verified cover and better existing Chinese name. Original edition IDs, issue numbers, fixed windows and schemas were preserved.
- Eight older September English editions were completed, twelve verified official-name rules were added, and affected English overlays were synchronized. Final content commit `646331af48666d7008b4c40866372069a2101122` contains 73 archives, 818 stories and 1,930 calendar records; all 73 English editions are available. Strict same-product/date/region/release-scope/overlapping-platform scanning finds no remaining duplicate pair. These are historical record counts, not unique games or a claim of exhaustive source coverage.
- The last October 19 media run added four verified Xbox covers and rejected a mismatched football product rather than supplying the wrong image. Latest October 22 has verified media for all ten stories and 69 calendar records. Across all archives, 40 news images and 89 calendar covers remain unavailable with explicit reasons. The candidate review still includes deferred work; unreconciled candidates were not represented as verified releases.
- Missing optional English media text now receives presentation-only English fallback from the existing translated headline or original English game name, with a generic cover fallback when that name is absent. Explicit English descriptions remain preferred. Canonical data and media provenance are not changed.
- Final local acceptance: 920 tests across 124 files, all 73 archive/locale checks, type checking and build passed. Real Git/Node deployment tests occasionally exceeded the default five seconds under full-suite contention; the pure-Node reconciliation suite now has a local 15-second scheduling budget. Assertions, global test configuration and production deadlines were not relaxed.
- Final production code `977962d68c853c8a90ee93c52d7905cab33ee725` was deployed by Pages run `39849987469` / job `120073252736`; durable state `3331cff557ea519154f0da6a0b8988d79f361962` records the exact successful deployment. All 45 committed publication states are covered, and eight open continuations retain their deployed previous publication. Cloud-browser verification confirmed Chinese 11→69→11 keyboard switching, English 11→69, the historical October 19 calendar's 72 unfiltered records, and live English news/cover fallback text after the final deployment. No mobile-device certification or exhaustive fact-research claim is implied.

## MNT-20261024-01 — Resolve manual story identity and complete localized presentation

- October 24's first rejected editorial submission had an invalid archive-title prefix/length. The following submission passed the unchanged validator and published successfully; this was a repaired input error, not an unresolved scheduler failure.
- A local replay of the current edition exposed a separate manual-revision defect: several distinct Modern Warfare 4 stories share a title key, but the previous title-key map selected its last entry even when a correct explicit entry ID was supplied. Manual revisions now resolve explicit IDs within the same subject and event, prefer an unambiguous existing event when no ID is supplied, and reject ambiguous legacy subject matches instead of choosing the last story. Wrong-event, cross-subject and missing explicit IDs remain rejected; news-continuation/showcase guards and global-ledger isolation are unchanged.
- English presentation retained Chinese unavailable-image reasons and ignored existing asset-specific translated credit labels. The shared projection now preserves nonblank translated notes, directs readers to the Chinese edition for untranslated audit details without inventing a failure reason, and uses only a matching asset's nonblank English credit. Canonical notes, media identity, URLs, provenance and availability status remain untouched. Blank notes on verified media do not falsely claim unavailability.
- The editorial contract now explicitly requires official mainland Chinese version/character/update terminology for Chinese games rather than English back-translation, while keeping English overlays in English and prohibiting new event facts or source-grade upgrades from terminology lookup. October 24's Genshin Impact copy is the bounded same-edition correction target; earlier already-Chinese coverage is not replayed. Official terminology evidence: https://ys.mihoyo.com/main/m/news/detail/166992 and the official Chinese trailer; character spellings are supported by the official account at https://www.bilibili.com/list/401742377/?bvid=BV1zi7Y6BEdS&oid=116810225555111 .
- Verification: regressions cover same-game independent stories, explicit/implicit event selection, wrong/absent IDs, ambiguous legacy identities, translated credits, unavailable/blank notes and placeholder preservation. Supported classic routes and GSAP remain reachable and were not deleted as alleged redundancy. This entry records implementation and local verification; publication, English completeness and exact Pages receipts are checked separately before release acceptance. No new service, credentials, schedule, public schema or fact window was introduced.
- Final local aggregate check passed 937 tests across 124 files, all 75 Canonical archive and locale validations, type checking and production build. The independently reviewed publisher and presentation changes preserve the existing publication gates.

## 2026-10-30 — Preserve availability and exact committed replay receipts

- October 7's calendar no-op returned `localeStatus: unchanged`, which is a presentation operation rather than a valid durable availability state. The publisher now validates the retained English overlay against current Canonical and reports available/unavailable, without claiming an unchanged overlay was repaired.
- Its publication receipt had already consumed the continuation when locale acknowledgement failed. Exact committed retries now take a read-only early exit only when the current packet/submission, latest committed receipt, Canonical decision digest, original full inbox, ancestor commit and byte-identical target archive agree. The completed request never grants rebuild authority; changed submissions, stale archives and divergent commits remain rejected. Replay skips global-ledger feedback and does not write Canonical or old English.
- Focused regression tests cover the identity/ancestry/byte guards and valid, absent and invalid retained English. The actual October 7 packet and original submission replayed locally with unchanged publication files and available English. Production recovery and deployment receipts are verified separately.

## 2026-11-04 — Preserve same-edition news source reports

- November 3's compact six-candidate news continuation retained the published stories but replaced its earlier source checks, non-inclusion records and tracking prose. Trusted news continuations now accumulate those reports, deduplicate checks, supersede decided event keys, retain only the current news-budget notice and rebuild tracking prose from published entries. English merging requires a valid same-edition baseline; manual revision report replacement remains unchanged. Calendar-only continuations no longer reintroduce the original news packet's stale omitted-candidate count.
- The existing SHA-leased archive-correction transaction now accepts explicitly reviewed bilingual source-report prose corrections. Report-only corrections cannot change stories, calendars, issue/window identity, fact digests, audit counters, calendar receipts or the committed decision digest. They use the existing trusted English builder, full check and Secondary publication path. This enables the authorized November 3 repair without replaying resolved candidates or changing November 4 latest. Publication and live verification are recorded separately.


## 2026-11-07 — Preserve catch-up context and publisher handoff

- Catch-up filters and expanded result counts previously lived only in component memory. URL state now retains exact dates, topic identity and pagination; following an original story saves the return scroll position. Language links preserve the selected window, unknown topics remain explicit, and topic counts reflect the selected dates. Shared links pin dates rather than drifting with tomorrow's index. The feature reuses published summaries and the existing static index with no new model calls or discovery.
- The October 19 calendar continuation inbox committed on November 7 used `[skip ci]`, leaving its valid packet unconsumed with no publisher run. The scheduled editorial contract now prohibits CI-skip markers in editorial, locale-inbox and wake handoffs. Recovery resubmits semantically identical validated JSON through the existing publisher; no direct Canonical or durable-state mutation is introduced. Generated secondary-publication commits with their existing explicit dispatch are unaffected.
- Regression coverage includes malformed URLs, exact topic identity, pinned/custom windows, missing topics, localized link state, clipboard failure/stale callbacks, pagination and delayed-index scroll restoration under React StrictMode. The full aggregate check and exact deployment receipt are required before this work is declared released.

## 2026-11-07 — Make rejected archive-title feedback actionable

- Submission and publisher errors previously gave only the prefix/8–40 rule even when confirmed-subject insertion or registered-name localization changed the checked title. Diagnostics now quote the actual checked value, expected prefix, trimmed Unicode code-point count and exact shortfall/overflow. Oversized diagnostic previews are capped at 120 code points while the reported count still covers the entire value.
- This is feedback-only: raw and normalized acceptance, title normalization, continuation presentation preservation, English overlay rules, issue/window identity and publication gates are unchanged. English titles are not subjected to the Chinese 40-character limit. The existing publisher rejection of leading whitespace is now explicit.
- Regression coverage includes normalization expansion, registered Chinese localization, raw rejection despite a shorter normalized value, 7/8/40/41 boundaries, astral characters, non-string/oversized values, preserved continuation titles and English availability. No history rewrite, new model call, discovery request or dependency is introduced.

## 2026-11-07 — Reconcile reviewed GTA VI display topics

- Live Chinese/English topic histories split the November 6 and November 7 GTA VI stories into 15- and 2-record groups despite their matching original game identity. Two other reviewed legacy keys each held one additional story.
- An explicit three-alias display mapping now joins those four known keys into one 19-record history as of November 7. The audit is recorded in `docs/READING_SAMPLE.md`. Incoming old URLs, filtering, topic selection, copy links and language links share the resolver; no name-based or registry-generated matching is used.
- Original archive keys, IDs, facts, uncertainty labels, issue/window identity and source anchors remain unchanged. GTA Online and unreviewed same-name entities remain separate. No new model call, external lookup, index schema, publication gate or dependency is introduced.

## 2026-11-07 — Extend individually audited display identities

- A read-only bilingual production audit confirmed Phantom Blade Zero split into 1+1+4 stories and Cyberpunk 2077 into 1+1. Reviewed each of the eight archived stories and its stored source identity before adding three exact aliases to the existing display-only resolver; the audit and source links are in `docs/READING_SAMPLE.md`.
- Treat `steam-4115450` as an opaque historical key, not proof of a Steam app identity. Do not infer aliases from other app IDs, similar names, anime titles or companies. Cyberpunk: Edgerunners 2 remains separate, all eight stories remain distinct, and historical calendar records are not added to the news history.
- Real archive/English overlay regressions cover old URLs, counts, labels, source anchors, original copy, sharing, date filters and negative identity cases. No archive, locale, translation-registry, calendar, workflow or dependency changes; no additional model calls or discovery requests.

## 2026-11-10 — Repair missing PlayStation calendar covers

- GTA VI's current calendar row had only a Rockstar news article as its media source; the article title cannot establish exact product identity. The verified Hong Kong Simplified Chinese standard-edition PSN page supplies a 1024-square cover, but its language-availability suffix previously caused a false title mismatch. Register that exact product page for reuse and normalize only known PlayStation language suffixes, retaining edition, add-on and sequel boundaries.
- PSN extraction now reads the selected structured Product image and binds product URLs to its SKU; structured and page titles must agree. It no longer chooses an arbitrary first image-host URL. Source selection follows Simplified Chinese Hong Kong PSN, other PSN locales, Nintendo, Xbox and the existing remaining fallbacks. A bounded single-record media request now fills an absent/placeholder cover rather than returning “preserved” for missing media.
- Regression coverage checks exact SKU/title provenance, wrong/ambiguous editions, host boundaries, fallback order, read-only audit and isolated same-edition repair. The current cover is published through the existing trusted media-repair writer and Pages verification, not by editing historical facts. No schedule, model call, search budget, public schema or dependency changes.

## 2026-11-11 — Same-game platform records looked like duplicate calendar releases

The Nov 11 calendar inherited separate PS5 and Xbox records for Where Winds Meet's Nov 13 Hutuo anniversary update. Each has a valid platform primary source, but rendering one full card per record repeated its cover and title. Group same-identity/date/region records at presentation time while retaining each platform's type, note and source. Do not delete source records or infer event equivalence. Regression tests cover the production pair, differing releases, dates, regions, names, absent identities, cover selection and Chinese/English rendering. No schema, archive, schedule or model/retrieval change.

## 2026-11-12 — Creator biography mistaken for a new game's identity

MEGALITH's AUTOMATON headline began with its creator's older Milk title, so first-quoted-title extraction assigned the old game's topic key and image seed. Explicit Japanese creator/new-work announcement constructions now select the announced game. Manual same-edition identity repair also supports this narrowly corroborated new-game case: an affirmative separate sentence in already-opened packet evidence, original acknowledged packet SHA, exact old key/entry/event/time/source bindings, unchanged shared facts and trusted publication authorization remain required. No added discovery, model calls, schedule or data-window changes. Existing images remain untouched by identity repair; their source must be reviewed separately.

## 2026-12-01 — Prevent recycled announcements and restore Nintendo UK cover matching

- Issue 113 reprinted the same Silksong date announced in issue 110 and stated a litigant's amount without clear attribution. The Daily editing contract now compares likely relays against three preceding editions and requires equivalent attribution in both languages.
- Three Nintendo UK covers in the same issue were missing. Official product metadata is compared after removing only the Nintendo UK storefront suffix; exact edition names and conflicting metadata remain protected. Two exact product URLs were added to the media catalog and A.O.T. 3 is recorded as an official alias without changing the selected Chinese name. Covers still publish through the trusted media writer.
