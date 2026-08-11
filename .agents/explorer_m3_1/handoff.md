# Handoff Report — M3 StockDetail & KLineChart DDX Integration

## 1. Observation
1. **`package.json`**: Line 15 specifies `"klinecharts": "^9.8.11"` and Line 20 specifies `"recharts": "^2.15.1"`.
2. **`node_modules/klinecharts/dist/index.d.ts`**: Line 1136 exports `export declare function registerIndicator<D>(indicator: IndicatorTemplate<D>): void;`. Line 872 exports `createIndicator: (value: string | IndicatorCreate, isStack?: boolean, paneOptions?: PaneOptions, callback?: () => void) => Nullable<string>;`. Line 28 defines `KLineData` interface with `[key: string]: any;`.
3. **`src/components/charts/KLineChart.jsx`**: Lines 1-3 import `init, dispose` from `'klinecharts'`. Lines 66-70 invoke `chart.createIndicator('MA', true, { id: 'candle_pane' }); chart.createIndicator('VOL', false, { height: 110 }); chart.createIndicator('MACD', false, { height: 130 });`.
4. **`functions/api/dde.ts`**: Lines 10-100 handle `GET /api/dde?code=...&days=...`, returning `{ success: true, summary: { ... }, history: [ { date, ddx, ddy, ddz, superLargeNet, largeNet, mediumNet, smallNet, mainRatio, controlRating }, ... ] }`.
5. **`src/utils/dde.js`**: Line 9 defines `classifyOrder(amount)` (>100w super_large, 20-100w large, 4-20w medium, <4w small). Line 109 defines `calculateControlRating({ ddx, mainNetRatio, changePct, continuousRedDays, ddx5d })` returning one of `'高度控盘' | '主力建仓' | '震荡洗盘' | '主力出货' | '中性'`. Line 151 defines `calculateDdeSeries(dailyRecords)`.
6. **`src/pages/StockDetail.jsx`**: Lines 63-90 load kline and flow data via `fetchWithRetry`. Lines 105-126 construct `displayKlineData`. Lines 179 render `<KLineChart data={displayKlineData} ... />`.
7. **`src/services/api.js`**: Lines 45-103 define `getDirectEastmoneyUrl(apiUrl)` for JSONP fallback, currently covering `/api/indices`, `/api/kline`, `/api/quote`, `/api/flow`, `/api/north`, `/api/sectors`, `/api/market`, `/api/search`.

## 2. Logic Chain
1. **Observation 1 & 2** show `klinecharts` 9.8.11 supports `registerIndicator` to create custom indicator types where `styles` functions can style bars dynamically based on custom data properties (e.g. `color: ddx >= 0 ? '#e53e3e' : '#38a169'`).
2. **Observation 3** shows `KLineChart.jsx` initializes KLineCharts panes using `chart.createIndicator`. By adding `registerIndicator` for `'DDX'` and calling `chart.createIndicator('DDX', false, { height: 100 })`, DDX is rendered as a dedicated sub-pane whose timeline, scroll, zoom, and crosshair tools are natively synchronized with the candle pane.
3. **Observation 4 & 6** show `/api/dde` provides DDE metrics historical series (`history`). By fetching `/api/dde` in `StockDetail.jsx` alongside `/api/kline` and merging DDE metrics by date into `klineData`, each candle object receives `.ddx`, `.ddy`, etc., feeding both `KLineChart` and `DdeDashboardPanel`.
4. **Observation 5** shows `src/utils/dde.js` provides exact formulas for order classification (>100w super-large, 20-100w large, 4-20w medium, <4w small) and the 4-tier main fund control rating (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`).
5. **Observation 7** shows adding `/api/dde` to `getDirectEastmoneyUrl` in `src/services/api.js` ensures graceful client-side fallback if edge functions are offline.

## 3. Caveats
- Historical DDE dataset availability depends on EastMoney fallback or D1 database records. If a new stock symbol has no historical order flow data, `calculateDdeSeries` defaults gracefully to `ddx: 0` and `'中性'` rating without throwing errors.
- The indicator height for `DDX` in `KLineChart` should be set to 100px so the main chart height of 600px remains visually well balanced among Candle, VOL, DDX, and MACD.

## 4. Conclusion
The frontend UI integration for Milestone 3 is clear, robust, and completely feasible without third-party chart conflicts. `KLineChart.jsx` will utilize KLineCharts 9.8.11's `registerIndicator` API to add a DDX red/green indicator sub-pane with 100% timeline alignment. `StockDetail.jsx` will integrate `/api/dde` data, merge DDE historical series into `klineData`, and render a new `DdeDashboardPanel.jsx` component presenting the 4-tier main fund control rating badge, 4 order size breakdown cards, and fund flow ratio bar.

## 5. Verification Method
1. Execute `npm run build` to verify zero build or syntax errors.
2. Run Vite dev server (`npm run dev`) or test build preview (`npm run preview`), navigate to `http://localhost:5173/stock/600519`, and inspect:
   - Check that the KLineChart contains 4 panes: Candle, VOL, DDX, MACD.
   - Check that DDX bars display in red when DDX > 0 and green when DDX < 0.
   - Zoom/pan KLineChart and verify that the DDX sub-pane timeline aligns strictly with K-line candles.
   - Check that the DDE Dashboard Panel displays the control status rating badge (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`), 4-tier order breakdown amounts (超大单, 大单, 中单, 小单), and main vs retail fund flow ratio bar.
