## 2026-08-11T01:53:21Z
<USER_REQUEST>
You are explorer_2 working in e:/aicode/qoder/finance/.agents/explorer_2/.
Read the original request at e:/aicode/qoder/finance/ORIGINAL_REQUEST.md.

Your mission is to conduct a technical survey of the codebase regarding:
1. Cloudflare D1 database configuration (wrangler.json/jsonc, schema migrations, bindings).
2. Schemas and requirements for `fund_flow_daily` and `dde_indicators` tables.
3. Order classification logic (super-large >100w, large 20-100w, medium, small orders) and DDE indicators (DDX, DDY, main fund ratio).
4. Server/worker/API endpoints or cron jobs for calculating and persisting DDE data.

Investigate all relevant database, worker, schema, and API files in the repository.
Write your comprehensive analysis and findings to e:/aicode/qoder/finance/.agents/explorer_2/analysis.md and deliver handoff.md. Report back via send_message to orchestrator when finished.
</USER_REQUEST>
