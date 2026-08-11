## 2026-08-07T05:18:50Z
<USER_REQUEST>
You are the Project Orchestrator for the StockScope dynamic data & Cloudflare D1 integration project.
Your working directory is: e:\aicode\qoder\finance\.agents\orchestrator
Read the original user request located at e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md.

Key Tasks & Requirements:
1. R1. Cron Worker 重大事件自动提升与数据沉淀: 升级 cron-worker，增加 Event Promoter 提取与提升逻辑。轮询华尔街见闻、东方财富、CNBC、FRED等，筛选 relevanceScore >= 80 或含并购/重组/政策/美联储决议等关键字的重磅消息，自动构建结构化 EventItem 沉淀写入 D1 的 events 与 calendar_events 表。
2. R2. Pages Functions 接口解耦与 D1 数据库优先: 重构 functions/api/events.ts 与 functions/api/dashboard.ts，解绑定 static SEED_EVENTS/SEED_CALENDAR 静态数组，优先全量返回 D1 中的动态数据。
3. R3. 前端组件解耦与生产环境部署: 检查清理前端组件残留 Hardcoded 静态兜底数据。构建 Vite 生产产物 (npm run build) 无 TS/JSX 报错。使用 wrangler 部署至 Cloudflare Pages (npx wrangler pages deploy ./dist --project-name=stockscope) 并验证在线 API 输出。

Create plan.md and progress.md in your working directory e:\aicode\qoder\finance\.agents\orchestrator. Dispatch specialist workers as needed. When all requirements are met and verified, report completion.
</USER_REQUEST>
