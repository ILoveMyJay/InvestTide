# Changes Report — Milestone 2 (DDE & Main Fund Flow Backend)

## 1. D1 Database Schemas & Migrations
- **Updated `schema.sql`**: Appended table definitions and indexes for `fund_flow_daily` (daily fund flow records) and `dde_indicators` (DDE quant indicators and control ratings).
- **Created `migrations/0002_dde_fund_flow.sql`**: Contains standalone DDL statements for `fund_flow_daily` and `dde_indicators` tables along with high-performance indexes (`idx_fund_flow_symbol_date`, `idx_fund_flow_date_main`, `idx_dde_symbol_date`, `idx_dde_date_ddx`, `idx_dde_continuous_red`).

## 2. Quant Math Engine (`src/utils/dde.js`)
- **Created `src/utils/dde.js`**:
  - `classifyOrder(amount)`: Classifies single order amounts into 4 tiers (>100w super-large, 20-100w large, 4-20w medium, <4w small).
  - `calculateMainFundInflow(superLargeNet, largeNet)` & `calculateRetailFundInflow(mediumNet, smallNet)`: Main vs retail fund inflow calculations.
  - `calculateMainNetRatio(mainInflow, totalTurnover)`: Main fund ratio percentage calculation.
  - `calculateDDX`, `calculateDDY`, `calculateDDZ`: Direct Data Execution quant metric formulas.
  - `calculateControlRating({ ddx, mainNetRatio, changePct, continuousRedDays, ddx5d })`: Implemented deterministic 5-tier control rating logic (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`, `中性`).
  - `calculateDdeSeries(dailyRecords)`: Calculates multi-day rolling sums (`ddx3d`, `ddx5d`, `ddx10d`), 10-day red count (`redDays10d`), and consecutive red days (`continuousRedDays`) across time-series daily data.

## 3. DDE & Fund Flow Edge API (`functions/api/dde.ts`)
- **Created `functions/api/dde.ts`**:
  - Serves `GET /api/dde?code=...&days=60`.
  - Normalizes ticker codes using `parseTicker`.
  - Performs D1 database join query between `dde_indicators` and `fund_flow_daily`.
  - Built-in EastMoney Live API fallback (`push2his.eastmoney.com/api/qt/stock/fflow/daykline/get`) with real-time DDE metric calculation if D1 is unbound or returns empty results.

## 4. Dashboard Edge API Extension (`functions/api/dashboard.ts`)
- **Updated `functions/api/dashboard.ts`**:
  - Added `case 'dde_top'`: Returns Top20 main fund net buying list (`topBuying`) from D1 database or EastMoney live ranking API fallback.
  - Added `case 'dde_signals'`: Returns stocks with continuous DDE red signals (`continuous_red_days >= 3`) sorted by consecutive red days and DDX.

## 5. Cron Worker DDE Persistence Batch Job (`cron-worker/`)
- **Updated `cron-worker/src/types.ts`**: Added `FundFlowRecord` and `DdeRecord` interfaces.
- **Created `cron-worker/src/sources/eastmoney-dde.ts`**: Fetches daily fund flow and DDE metrics from EastMoney and processes them into structured records.
- **Updated `cron-worker/src/index.ts`**: Added `writeDdeAndFundFlow(db, ddeRecords, flowRecords)` with `db.batch()` chunking (400 items/chunk) and scheduled execution in `runCron()`.

## 6. Verification & Build
- Ran node unit tests on `src/utils/dde.js` — passed all assertions.
- Executed `npm run build` — succeeded in 23.74s with zero errors.
