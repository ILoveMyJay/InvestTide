# Handoff Report — Milestone 2 (DDE Backend & Schema Review)

## 1. Observation
- **Order Classification (`src/utils/dde.js:9-15`)**:
  `classifyOrder(amount)` maps >=1,000,000 to `super_large`, >=200,000 to `large`, >=40,000 to `medium`, and <40,000 to `small`. Tested via Node.js execution with values `1500000, 500000, 100000, 10000` — returned `super_large`, `large`, `medium`, `small`.
- **DDE/DDY/DDZ Formulas (`src/utils/dde.js:23-96`)**:
  Formulas implemented:
  `calculateDDX = ((superLargeNet + largeNet) / floatCap) * 100`
  `calculateDDY = ((sellOrders - buyOrders) / (floatShares / 10000)) * 100`
  `calculateDDZ = ((superLargeNet + 0.5 * largeNet) / turnover) * 100`
  Tested via Node.js execution — returned expected numbers without NaN/infinity errors.
- **Control Rating (`src/utils/dde.js:109-144`)**:
  `calculateControlRating` evaluated across combinations of `ddx`, `mainNetRatio`, `changePct`, `continuousRedDays`, and `ddx5d`.
- **SQL DDL (`schema.sql:138-201`, `migrations/0002_dde_fund_flow.sql:1-63`)**:
  Tables `fund_flow_daily` and `dde_indicators` defined with SQLite types, constraints, and 5 performance indexes.
- **API Fallback (`functions/api/dde.ts`, `functions/api/dashboard.ts`)**:
  Supports D1 database query, EastMoney HTTP API fallback (`push2his.eastmoney.com` and `push2.eastmoney.com`), and empty object fallback.
- **Build (`npm run build`)**:
  Command executed cleanly in 15.44s with 0 errors (`dist/assets/index-D9uBgF0N.js`).
- **SQL Pagination Bug (`functions/api/dde.ts:43-44`)**:
  `WHERE d.symbol = ? OR d.secid = ? ORDER BY d.trade_date ASC LIMIT ?` fetches the oldest records instead of the latest N days when total history in DB exceeds `days`.
- **Field Mismatch (`cron-worker/src/sources/eastmoney-dde.ts:154`)**:
  `float_shares: totalTurnover > 0 && closePrice > 0 ? totalTurnover / closePrice : 0` assigns traded volume (in shares) to free float shares column.

## 2. Logic Chain
1. Order flow tiers match exact threshold definitions (>100w, 20-100w, 4-20w, <4w).
2. DDE formulas and rating logic are deterministic and correctly implemented.
3. SQL DDL syntax is compliant with Cloudflare D1 (SQLite).
4. However, sorting by `trade_date ASC` before `LIMIT ?` in `functions/api/dde.ts` truncates the newest dates instead of oldest dates. If D1 stores 100 days of data and 60 days are requested, the user receives data from 100-40 days ago instead of today.
5. In `eastmoney-dde.ts`, equating daily traded volume to circulating float shares corrupts the `float_shares` field, inflating downstream DDX calculations.
6. Therefore, changes must be requested before merging or proceeding to Milestone 3 UI integration.

## 3. Caveats
- No live D1 database binding was attached during offline build verification (standard in dev environment). Fallback paths were verified via code analysis and static tests.

## 4. Conclusion
**Verdict**: REQUEST_CHANGES

Action items for `m2_worker_1`:
1. Fix SQL query in `functions/api/dde.ts` to fetch the most recent N days (`ORDER BY trade_date DESC LIMIT ?` subquery or reverse array after DESC fetch).
2. Fix `float_shares` calculation in `cron-worker/src/sources/eastmoney-dde.ts`.

## 5. Verification Method
1. Run `node -e "import('./src/utils/dde.js').then(m => console.log(m.classifyOrder(1000000)))"` to test utils.
2. Run `npm run build` to verify clean build without syntax/type errors.
3. Inspect `functions/api/dde.ts` SQL query structure and confirm `ORDER BY trade_date DESC` / subquery wrap.
