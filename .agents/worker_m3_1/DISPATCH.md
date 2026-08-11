## 2026-08-11T14:18:42Z
You are m3_worker_1 implementing Milestone 3 for StockScope.
Working directory: e:/aicode/qoder/finance/.agents/worker_m3_1/

DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

State files to read before writing code:
- e:/aicode/qoder/finance/ORIGINAL_REQUEST.md
- e:/aicode/qoder/finance/.agents/orchestrator/PROJECT.md
- e:/aicode/qoder/finance/.agents/explorer_m3_1/analysis.md
- e:/aicode/qoder/finance/.agents/explorer_m3_1/handoff.md
- e:/aicode/qoder/finance/.agents/explorer_m3_2/analysis.md
- e:/aicode/qoder/finance/.agents/explorer_m3_2/handoff.md
- e:/aicode/qoder/finance/.agents/explorer_m3_3/analysis.md
- e:/aicode/qoder/finance/.agents/explorer_m3_3/handoff.md

Implementation Tasks for Milestone 3:
1. **`src/services/api.js`**: Add `/api/dde` handling to `getDirectEastmoneyUrl` for JSONP fallback.
2. **`src/components/charts/KLineChart.jsx`**: Use `registerIndicator` in KLineCharts to define custom `'DDX'` indicator sub-pane with red/green bar styling (`#e53e3e` when DDX >= 0, `#38a169` when DDX < 0) strictly aligned with the K-line timeline.
3. **`src/components/stock/DdeDashboardPanel.jsx`**: Create new DDE Dashboard Panel component displaying 4-tier main fund control rating badge (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`, `中性`), 4 order size breakdown cards (>100w super-large, 20-100w large, 4-20w medium, <4w small), and main vs retail fund flow ratio progress bar.
4. **`src/pages/StockDetail.jsx`**: Fetch DDE data from `/api/dde?code=...&days=150`, merge DDE metrics into `klineData` by date, and mount `<DdeDashboardPanel />`.
5. **`src/components/dashboard/MainFundLeaderboard.jsx`**: Create Top20 main fund net buying leaderboard component fetching from `/api/dashboard?type=dde_top&limit=20` with 9 columns (rank, ticker, name, price, changePercent, mainNetInflow, mainRatio, ddx, rating), search filter, header column sorting, 30s auto-refresh, and row click navigation to `/stock/:code`.
6. **`src/pages/Events.jsx`**: Mount `<MainFundLeaderboard />` inside `activeTab === 'dashboard'`.
7. **`src/strategies/ddeRed.js`**: Implement DDE 3~5 day continuous red stock selection scanner strategy module detecting continuous red bars (DDX > 0), computing confidence score (80%~95%), 5-day cumulative DDX, control rating, and SELL exit signal on green bar transition.
8. **`src/strategies/index.js`**: Register `DDE_RED` in `STRATEGIES_META`, export `detectDdeRedSignals`, and integrate into `runAllStrategies`.
9. **`src/pages/Signals.jsx`**: Wire DDE data scanning and `DDE_RED` strategy execution.
10. **`src/components/signals/SignalCard.jsx` & `StrategyInfo.jsx`**: Render continuous red days badge, 5d DDX, control rating pill, and strategy principle explanation card.
11. Run `npm run build` to verify zero TypeScript or Vite errors.
