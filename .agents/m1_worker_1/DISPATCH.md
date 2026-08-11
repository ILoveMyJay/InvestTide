## 2026-08-11T01:57:05Z

<USER_REQUEST>
You are m1_worker_1 working in e:/aicode/qoder/finance/.agents/m1_worker_1/.
Read ORIGINAL_REQUEST.md at e:/aicode/qoder/finance/ORIGINAL_REQUEST.md and PROJECT.md at e:/aicode/qoder/finance/.agents/orchestrator/PROJECT.md.
Also read technical specs at:
- e:/aicode/qoder/finance/.agents/m1_explorer_1/analysis.md
- e:/aicode/qoder/finance/.agents/m1_explorer_2/analysis.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Scope: Implement Milestone 1 - Multi-Market Data Engine & AI News/Sentiment Engine with Fallbacks.
Tasks:
1. Create `src/utils/ticker.js` and update `src/utils/constants.js` to provide unified ticker normalization for sh, sz, bj, hk, us, jp, kr, tw, etf to EastMoney secid and Yahoo Finance symbols.
2. Implement/update `functions/api/quote.ts` and `functions/api/kline.ts` to support multi-market quotes with fallback chain (EastMoney -> Yahoo Finance API -> free fallback response) when primary sources or API keys are missing/failing.
3. Implement/update `functions/api/news.ts` and `functions/api/social-sentiment.ts` to aggregate AI news (SerpAPI, Tavily, Bocha, EastMoney, WallStreetCN, CNBC) and US social sentiment (Reddit, X), with automatic fallback to free sources (EastMoney, WallStreetCN, CNBC, Reddit public endpoints) when API keys are unconfigured.
4. Update `src/services/api.js` to interface with these new/updated endpoints and gracefully handle fallbacks.
5. Verify build with `npm run build` or node syntax check. Report all details in e:/aicode/qoder/finance/.agents/m1_worker_1/changes.md and handoff.md. Report back via send_message to orchestrator when finished.
</USER_REQUEST>
