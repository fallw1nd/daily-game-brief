# Daily Game Brief

每天北京时间 12:00 计划发布的可核验游戏行业日报；事实窗口在 10:10 封窗。页面由结构化 Canonical 数据渲染，历史早报/晚报保持归档，不再作为当前生产 cadence。

## Production docs

- [AGENTS.md](AGENTS.md)：仓库级工作与编辑边界。
- [docs/SCHEDULED_TASK_PROMPT.md](docs/SCHEDULED_TASK_PROMPT.md)：唯一启用的 ChatGPT Daily 编辑任务契约。
- [docs/AUTOMATION_ARCHITECTURE.md](docs/AUTOMATION_ARCHITECTURE.md)：GitHub/ChatGPT 职责、状态机、恢复和发布路径。
- [docs/DATA_PIPELINE.md](docs/DATA_PIPELINE.md)：Canonical、证据、译名、日历和双语数据契约。
- [docs/MEDIA_PIPELINE.md](docs/MEDIA_PIPELINE.md)：新闻图与封面流程。
- [docs/RELEASE_CALENDAR.md](docs/RELEASE_CALENDAR.md)：未来 15 天发售发现与核验。
- [docs/SHOWCASE_RECOVERY.md](docs/SHOWCASE_RECOVERY.md)：发布会补齐的有界 continuation 规则。
- [docs/SECOND_PUBLISH.md](docs/SECOND_PUBLISH.md)：用户触发“二次发布”时执行的近期审计、同期修订、译名补全、内容回填与完整验收契约。

历史事故、一次性验收与已完成迁移只记录在 [docs/MAINTENANCE_LOG.md](docs/MAINTENANCE_LOG.md)，不作为生产指令。

## Local development

```bash
npm install
npm run dev
npm run check
```

用 `npm run news:trails` 可在本地从已归档的简报生成一份有上限的跟踪清单。[新闻小尾巴说明](docs/NEWS_TRAILS.md)介绍分级、回查、周刊取材和失效条件。跟踪清单不写回日报。

[日报头版](docs/FRONT_PAGE.md)按内容、日历、风向、往期排列。[风向](https://fallw1nd.github.io/daily-game-brief/#outlook)每周更新，支持查看报道依据和回看。旧的[周刊链接](https://fallw1nd.github.io/daily-game-brief/?weekly=latest)继续可用。站点构建只使用公开归档及已收录的稿件。可用 `npm run weekly:audit` 核查成稿和回放试刊，用 `npm run weekly:export` 导出离线版。生成新稿和核查预测的方法见[周刊说明](docs/WEEKLY.md)。
