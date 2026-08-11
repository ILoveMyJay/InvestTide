## 2026-08-11T02:08:12Z
<USER_REQUEST>
You are m2_explorer_1 working in e:/aicode/qoder/finance/.agents/m2_explorer_1/.
Read ORIGINAL_REQUEST.md at e:/aicode/qoder/finance/ORIGINAL_REQUEST.md and PROJECT.md at e:/aicode/qoder/finance/.agents/orchestrator/PROJECT.md.
Also check explorer_2 analysis at e:/aicode/qoder/finance/.agents/explorer_2/analysis.md.

Scope: Milestone 2 - DDE & Main Fund Flow Backend + D1 Database Persistence.
Tasks:
1. Formulate exact DDL for `fund_flow_daily` and `dde_indicators` tables in `schema.sql` and migration script.
2. Design exact order classification rules (>100w super-large, 20-100w large, 4-20w medium, <4w small) and DDE indicators calculation logic (DDX, DDY, main fund ratio, control rating: 高度控盘, 主力建仓, 震荡洗盘, 主力出货).
3. Design code specification for `functions/api/dde.ts`, `functions/api/dashboard.ts` (type=dde_top), and `cron-worker/` for batch processing & Cloudflare D1 query/write functions.

Write your analysis report to e:/aicode/qoder/finance/.agents/m2_explorer_1/analysis.md and deliver handoff.md. Report back via send_message when done.
</USER_REQUEST>
