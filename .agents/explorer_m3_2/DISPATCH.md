## 2026-08-11T06:16:51Z
You are m3_explorer_2 in project StockScope.
Working directory: e:/aicode/qoder/finance/.agents/explorer_m3_2/

Read the following state files first:
- e:/aicode/qoder/finance/ORIGINAL_REQUEST.md
- e:/aicode/qoder/finance/.agents/orchestrator/PROJECT.md

Task:
Investigate `src/pages/Events.jsx` and related UI components.
Analyze:
1. Current structure of `Events.jsx`.
2. How to add the Top20 main fund net buying leaderboard component to `Events.jsx`.
3. How to fetch dynamic leaderboard data from `/api/dashboard?type=dde_top&limit=20`.
4. Table/card layout, columns (rank, ticker, name, price, changePercent, mainNetInflow, mainRatio, ddx, rating), sorting, styling (Tailwind CSS), and fallback/loading states.

Write your detailed findings and implementation spec to `e:/aicode/qoder/finance/.agents/explorer_m3_2/analysis.md` and `handoff.md`. Include exact file paths, prop structures, imports, and code changes needed.
Then send a message back to parent orchestrator with your summary and handoff report path.
