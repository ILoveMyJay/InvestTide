# Implementation Plan — StockScope Multi-Market Data Engine & DDE System

## Objective
Build a multi-market, multi-source financial data engine with fallback mechanisms, a DDE (Data Display Equilibrium) & Main Fund Flow calculation and D1 persistence backend, and frontend visualizations in StockDetail.jsx, Events.jsx, and Signals.jsx, verified by clean build (`npm run build`).

## Phases

### Phase 0: Survey & Codebase Architecture Discovery
- Dispatch 3 parallel Explorers:
  - `explorer_1`: Backend & Data Engine survey (multi-market tickers, free fallbacks Yahoo/AkShare/EastMoney, AI news search SerpAPI/Tavily/Bocha, US social sentiment).
  - `explorer_2`: DDE Calculation & D1 Database survey (Cloudflare D1 binding, `fund_flow_daily` and `dde_indicators` schemas, super-large/large/medium/small order calculations, DDX/DDY metrics).
  - `explorer_3`: Frontend UI & Build survey (`StockDetail.jsx` K-line and DDX bar chart alignment, `Events.jsx`, `Signals.jsx`, Top20 main fund buying & DDE continuous red signals, build configuration).
- Merge Explorer findings into `PROJECT.md`.

### Phase 1: Milestone Decomposition & Interface Definition
- Milestone 1 (M1): Multi-Market & Multi-Source Data Engine with Fallbacks.
- Milestone 2 (M2): DDE & Main Fund Flow System with D1 Tables (`fund_flow_daily`, `dde_indicators`).
- Milestone 3 (M3): Frontend UI Dashboard & Visualizations (`StockDetail.jsx`, `Events.jsx`, `Signals.jsx`).
- Milestone 4 (M4): Integration, Build & E2E Verification (`npm run build` & validation).

### Phase 2: Execution & Verification
- Per milestone: Explorer -> Worker -> Reviewer -> Challenger -> Auditor -> Gate check.
- Track progress, resolve issues, ensure zero integrity violations.

### Phase 3: Final Build & Handoff
- Verify clean `npm run build`.
- Final audit and synthesis.
- Report completion to Sentinel.
