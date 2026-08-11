# Original User Request

## 2026-08-07T05:18:37Z

<USER_REQUEST>
将 StockScope 财经看板网站中的所有静态硬编码数据（重大事件、财经日历、科技巨头 CapEx、韩国外资数据等）全面转换为从 Cloudflare D1 数据库及实时 API 动态拉取。同时升级 `cron-worker`，使其能够自动识别并沉淀高重要性大事件入库。

Working directory: e:\aicode\qoder\finance
Integrity mode: development

## Requirements

### R1. Cron Worker 重大事件自动提升与数据沉淀
升级 `cron-worker`，增加重大事件提取与提升逻辑（Event Promoter）。当轮询华尔街见闻、东方财富、CNBC、FRED 等数据源时，对评分 `relevanceScore >= 80` 或包含重要关键字（并购/重组/政策/美联储决议）的重磅消息，自动构建结构化 `EventItem` 并沉淀写入 D1 的 `events` 与 `calendar_events` 表。

### R2. Pages Functions 接口解耦与 D1 数据库优先
重构 `functions/api/events.ts` 与 `functions/api/dashboard.ts`，解除对静态 `SEED_EVENTS` / `SEED_CALENDAR` 等数组的硬依赖。当 D1 数据库存在记录时，优先全量返回 D1 中的动态数据。

### R3. 前端组件解耦与生产环境部署
检查并清理前端组件中残留的静态 Hardcoded 兜底数据。构建 Vite 生产产物并通过 `wrangler` 部署至 Cloudflare Pages，验证整条“数据抓取 → D1 存储 → Pages API 读取 → 前端展示”链路。

## Acceptance Criteria

### 自动化与数据库校验
- Cron Worker 部署成功，执行后在 D1 `events` 表中生成符合条件的动态事件记录。
- `/api/events` 接口返回的数据全量来自 D1，不再依赖代码硬编码种子数据。

### 前端体验与构建部署
- `/events` 页面下“重大事件时间轴”、“7x24 实时快讯”、“财经日历”无缝呈现动态数据。
- `npm run build` 构建无 TS/JSX 报错。
- `npx wrangler pages deploy ./dist --project-name=stockscope` 完成部署并验证在线 API 输出。
</USER_REQUEST>
