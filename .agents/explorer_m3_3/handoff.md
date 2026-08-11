# Handoff Report — explorer_m3_3

## 1. Observation

- **Strategy Registry & Execution**:
  - `src/strategies/index.js` defines `STRATEGIES_META` (lines 7–14) with 5 tech strategies (`TD9`, `GOLDEN_PIT`, `MACD`, `BOLL_KDJ`, `DUAL_MA`) and exports `runAllStrategies(klineData)` (lines 16–91).
  - Individual strategies like `src/strategies/macd.js` (lines 1–45) and `src/strategies/goldenPit.js` (lines 1–54) iterate over price data, returning arrays of `{ index, date, price, type, strategyName, code, confidence, reason }`.
- **DDE Analytics Infrastructure**:
  - `src/utils/dde.js` (lines 151–255) contains `calculateDdeSeries(dailyRecords)`, computing `ddx`, `ddy`, `continuousRedDays`, `ddx3d`, `ddx5d`, `ddx10d`, and `controlRating` (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`, `中性`).
  - Edge API `functions/api/dde.ts` (lines 10–197) serves `/api/dde?code=...&days=60` with D1 lookup and EastMoney fallback.
  - Edge API `functions/api/dashboard.ts` (lines 351–452) serves `/api/dashboard?type=dde_signals&limit=30&min_red_days=3` for market-wide continuous red stocks.
- **Signals Page & UI**:
  - `src/pages/Signals.jsx` (lines 18–75) batch-scans watchlist items via `/api/kline`, calling `runAllStrategies(klines)` and rendering `SignalCard` grid and `StrategyInfo` principles.
  - `src/components/signals/SignalCard.jsx` (lines 6–131) displays signal type, price, date, confidence, and lifecycle backtest performance (`cyclePerformance`).
  - `src/components/signals/StrategyInfo.jsx` (lines 3–43) lists strategy mechanism cards.

## 2. Logic Chain

1. **Current Registry Mechanism**:
   Adding a strategy requires: (a) creating `src/strategies/<strategyName>.js`, (b) registering its meta in `STRATEGIES_META` in `src/strategies/index.js`, (c) executing it inside `runAllStrategies`, and (d) having it return standardized signal objects so `cyclePerformance` backtest matching can operate transparently.
2. **DDE Strategy Implementation**:
   DDE continuous red bars are defined by `ddx > 0` for 3~5 consecutive trading days (`continuousRedDays >= 3`). By inspecting `continuousRedDays` produced by `calculateDdeSeries` (from `src/utils/dde.js`), `detectDdeRedSignals` can generate `BUY` signals when `redDays === 3 | 4 | 5` and a corresponding `SELL` signal when `ddx` turns negative after 3+ red days, enabling full BUY ➔ SELL lifecycle performance tracking in `runAllStrategies`.
3. **Data Integration & UI Upgrade in `Signals.jsx`**:
   `Signals.jsx` can fetch DDE history via `/api/dde` (or `/api/dashboard?type=dde_signals`) to pass to `runAllStrategies`. The UI updates naturally through `STRATEGIES_META` tab selection, with `SignalCard.jsx` showing DDE-specific badges (consecutive red days, 5-day cumulative DDX, control rating) and `StrategyInfo.jsx` explaining DDE principles.

## 3. Caveats

- When user watchlist is empty, fallback stocks are scanned. If network connectivity to EastMoney live API is degraded, `/api/dde` falls back gracefully to D1 or empty structures without crashing.
- `calculateDdeSeries` assumes time series data is sorted in ascending date order (oldest to newest). `runAllStrategies` relies on this ordering for correct index matching.

## 4. Conclusion

The specification for `src/strategies/ddeRed.js` and `Signals.jsx` integration is fully detailed in `.agents/explorer_m3_3/analysis.md`. The design fits directly into the existing strategy registry, leverage existing DDE utilities (`src/utils/dde.js`) and Edge APIs (`/api/dde`, `/api/dashboard`), and provides complete UI rendering enhancements.

## 5. Verification Method

- **Code Review**: Verify `analysis.md` for exact code changes across `src/strategies/ddeRed.js`, `src/strategies/index.js`, `src/pages/Signals.jsx`, `src/components/signals/SignalCard.jsx`, and `src/components/signals/StrategyInfo.jsx`.
- **Build Verification**: Run `npm run build` after implementation to verify no syntax or type errors occur.
- **Runtime Verification**: Navigate to `/signals` in browser, verify the "DDE 连续飘红" tab appears, signals are detected, cards render red day badges and rating pills, and bottom strategy principles card is visible.
