# Project: StockScope Multi-Market Data Engine & DDE System

## Architecture
- **Backend / Edge Functions**: Cloudflare Pages Functions (`functions/api/`) and `cron-worker/` interacting with Cloudflare D1 database (`DB`).
- **Data Engine Layer**: Multi-market quote resolution (`sh`, `sz`, `hk`, `us`, `jp`, `kr`, `tw`, `etf`), multi-source fallback (EastMoney <-> Yahoo Finance / AkShare), AI News & Sentiment aggregation (SerpAPI, Tavily, Bocha, EastMoney, WallStreetCN, CNBC, Reddit, X).
- **Quant / DDE Analysis Layer**: Order flow classification (>100w super-large, 20-100w large, 4-20w medium, <4w small), DDX/DDY metrics, main fund ratio, control status rating calculation, D1 persistence (`fund_flow_daily`, `dde_indicators`).
- **Frontend Layer**: React 18 + KLineCharts 9.8.11 + Recharts + Tailwind CSS. `StockDetail.jsx` (K-line aligned DDX sub-pane, flow ratio, rating), `Events.jsx` (Top20 main fund buying leaderboard), `Signals.jsx` (DDE continuous red strategy scanner).

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Multi-market Ticker Resolver | Ticker prefix conversion for sh, sz, hk, us, jp, kr, tw, etf | M1 | ORIGINAL_REQUEST §R1 |
| 2 | Multi-source Quote Fallback | EastMoney <-> Yahoo Finance / AkShare smooth fallback when API keys missing | M1 | ORIGINAL_REQUEST §R1 |
| 3 | AI News & Sentiment Engine | Aggregation from SerpAPI/Tavily/Bocha/EastMoney/WallStreetCN/CNBC + Reddit/X sentiment with fallback | M1 | ORIGINAL_REQUEST §R1 |
| 4 | Cloudflare D1 Schemas | `fund_flow_daily` & `dde_indicators` tables in D1 schema.sql | M2 | ORIGINAL_REQUEST §R2 |
| 5 | DDE Calculation Engine | Super-large, Large, Medium, Small order classification, DDX, DDY, main fund ratio, status rating | M2 | ORIGINAL_REQUEST §R2 |
| 6 | DDE & Fund Flow API Routes | `GET /api/dde` & `GET /api/dashboard?type=dde_top` endpoints | M2 | ORIGINAL_REQUEST §R2 |
| 7 | StockDetail DDX K-Line Sub-pane | Timeline-aligned DDX red/green bar chart, flow ratio pie/bars & rating badge under K-line | M3 | ORIGINAL_REQUEST §R3 |
| 8 | Events Top20 Leaderboard | Top20 main fund net buying leaderboard in Events.jsx | M3 | ORIGINAL_REQUEST §R3 |
| 9 | Signals Continuous Red Strategy | 3~5 day continuous DDE red stock scanner strategy in Signals.jsx | M3 | ORIGINAL_REQUEST §R3 |
| 10| Clean Build Verification | `npm run build` succeeds with zero errors | M4 | ORIGINAL_REQUEST §Acceptance Criteria |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| M1 | Multi-Market Data Engine | Multi-market quote resolution, Yahoo/AkShare fallback engine, AI news & sentiment functions | none | DONE |
| M2 | DDE & Main Fund Flow Backend | D1 schemas (`fund_flow_daily`, `dde_indicators`), DDE quant formulas, D1 persistence & API routes | M1 | DONE |
| M3 | Frontend UI Integration | K-line aligned DDX sub-pane & rating in StockDetail.jsx, Top20 leaderboard in Events.jsx, DDE red scanner in Signals.jsx | M2 | DONE |
| M4 | Integration & Build Verification | End-to-end testing, TypeScript/Vite build check (`npm run build`), forensic audit | M1, M2, M3 | DONE |

## Interface Contracts
### Data Engine ↔ Backend API Functions
- Ticker Resolver: `normalizeTicker(code: string): { market: string, symbol: string, yahooSymbol: string, eastmoneySecId: string }`
- Quote Fallback: `fetchQuoteWithFallback(ticker: string, env: Env): Promise<QuoteData>`
- News Engine: `fetchNewsWithFallback(query: string, env: Env): Promise<NewsItem[]>`

### DDE API ↔ Frontend Components
- `GET /api/dde?code=600519&days=60`:
  Returns `{ code: string, history: Array<{ date: string, ddx: number, ddy: number, superLargeNet: number, largeNet: number, mediumNet: number, smallNet: number, mainRatio: number, rating: string }> }`
- `GET /api/dashboard?type=dde_top&limit=20`:
  Returns `{ topBuying: Array<{ code: string, name: string, price: number, changePercent: number, mainNetInflow: number, mainRatio: number, ddx: number, rating: string }> }`

## Code Layout
- Backend / Functions: `functions/api/`, `cron-worker/`
- Schemas: `schema.sql`, `migrations/`
- Data Engine / Services: `src/services/`, `src/utils/`
- Components: `src/components/`, `src/pages/` (StockDetail.jsx, Events.jsx, Signals.jsx)
- Strategies: `src/strategies/`
