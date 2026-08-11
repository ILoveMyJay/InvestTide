# Code Review Report — Milestone 2 (DDE Backend & Schema)

## Review Summary

**Verdict**: REQUEST_CHANGES

The implementation of Milestone 2 DDE Utilities & Schema is generally well-structured, clean, and includes complete fallback mechanisms and unit test verification. However, there are **2 Major findings** that need to be addressed before approval:
1. In `functions/api/dde.ts`, the D1 SQL query uses `ORDER BY d.trade_date ASC LIMIT ?`, which fetches the **oldest N days** from the database instead of the **most recent N days**.
2. In `cron-worker/src/sources/eastmoney-dde.ts`, `float_shares` is populated using `totalTurnover / closePrice`, which computes daily traded volume (成交股数) rather than circulating free float shares (自由流通股本).

---

## Findings

### [Major] Finding 1: D1 Query returns oldest records instead of latest N days in `functions/api/dde.ts`

- **What**: The SQL query in `functions/api/dde.ts` sorts by `trade_date ASC` before applying `LIMIT ?`.
- **Where**: `functions/api/dde.ts`, lines 43-44:
  ```sql
  WHERE d.symbol = ? OR d.secid = ?
  ORDER BY d.trade_date ASC
  LIMIT ?
  ```
- **Why this is a problem**: When historical data in D1 contains more records than the requested `days` parameter (e.g., 120 days stored, `days=60`), SQLite will return the 60 earliest historical records (e.g. from 6 months ago) rather than the most recent 60 days up to today. As a result, the frontend K-line sub-pane will render stale historic data instead of recent DDE indicators.
- **Suggestion**: Wrap in a subquery to select the latest `days` records first and then order by date ascending for timeline display:
  ```sql
  SELECT * FROM (
    SELECT 
      d.symbol, d.secid, d.trade_date, d.ddx, d.ddy, d.ddz, d.main_net_ratio,
      d.super_large_net, d.large_net, d.medium_net, d.small_net,
      d.ddx_3d, d.ddx_5d, d.ddx_10d, d.red_days_10d, d.continuous_red_days,
      d.control_rating, d.close_price, d.change_pct,
      f.super_large_inflow, f.super_large_outflow,
      f.large_inflow, f.large_outflow, f.medium_inflow, f.medium_outflow,
      f.small_inflow, f.small_outflow, f.main_inflow, f.retail_inflow, f.total_turnover
    FROM dde_indicators d
    LEFT JOIN fund_flow_daily f ON d.symbol = f.symbol AND d.trade_date = f.trade_date
    WHERE d.symbol = ? OR d.secid = ?
    ORDER BY d.trade_date DESC
    LIMIT ?
  ) ORDER BY trade_date ASC
  ```

### [Major] Finding 2: `float_shares` in `eastmoney-dde.ts` set to daily traded share volume instead of free float shares

- **What**: In `cron-worker/src/sources/eastmoney-dde.ts`, `float_shares` is calculated as `totalTurnover / closePrice`.
- **Where**: `cron-worker/src/sources/eastmoney-dde.ts`, line 154:
  ```ts
  float_shares: totalTurnover > 0 && closePrice > 0 ? totalTurnover / closePrice : 0
  ```
- **Why this is a problem**: `totalTurnover / closePrice` equals the daily traded volume in shares (成交股数), which is typically only 1% ~ 5% of total circulating float shares (自由流通股本). Storing daily traded volume into the `float_shares` column distorts the database semantics and causes any downstream DDX calculations that rely on `float_shares` to be inflated by 20x ~ 100x.
- **Suggestion**: If actual circulating float shares are not returned by EastMoney fund flow API, store `0` or fetch total circulating capital from a quote info endpoint, or document `float_shares` as `traded_volume` if intended.

### [Minor] Finding 3: Dynamic fallback DDX formula heuristic documented

- **What**: When float capital is unavailable from live APIs, `src/utils/dde.js` and `eastmoney-dde.ts` estimate `ddx = mainRatio * 0.1` and `ddy = ddx * 0.8`.
- **Where**: `src/utils/dde.js` line 185, `eastmoney-dde.ts` lines 83-84.
- **Why**: This is a reasonable heuristic fallback for A-share markets (10% main fund net ratio roughly translates to ~1.0% DDX), but should be documented in code comments as an estimated fallback when float capital data is absent.

---

## Verified Claims

1. **Order Classification (>100w, 20-100w, 4-20w, <4w)**:
   - Method: Code inspection of `classifyOrder` in `src/utils/dde.js` + Node.js execution.
   - Result: PASS. Correctly maps `>= 1000000` to `super_large`, `>= 200000` to `large`, `>= 40000` to `medium`, `< 40000` to `small`.
2. **DDX / DDY / DDZ Quant Metrics Math**:
   - Method: Verification of math formulas in `src/utils/dde.js` against standard quant definitions.
   - Result: PASS. `calculateDDX`, `calculateDDY`, `calculateDDZ`, `calculateMainNetRatio` formulas are exact and robust against division by zero.
3. **Control Rating Classification (5-tier)**:
   - Method: Execution of multi-scenario tests for `calculateControlRating`.
   - Result: PASS. Handles `'高度控盘'`, `'主力建仓'`, `'震荡洗盘'`, `'主力出货'`, `'中性'` with clear, non-overlapping priority logic.
4. **SQL DDL Syntax**:
   - Method: Inspection of `schema.sql` and `migrations/0002_dde_fund_flow.sql`.
   - Result: PASS. Syntax is 100% compliant with Cloudflare D1 / SQLite SQL DDL standards (proper `INTEGER PRIMARY KEY AUTOINCREMENT`, `REAL`, `datetime('now')`, `UNIQUE`, and indexes).
5. **API Fallback Handling**:
   - Method: Code inspection of `functions/api/dde.ts` and `functions/api/dashboard.ts`.
   - Result: PASS. Implements multi-tier fallback: D1 DB -> EastMoney Live HTTP API -> Empty zero-crash JSON response.
6. **Clean Build Verification**:
   - Method: Ran `npm run build`.
   - Result: PASS. Built successfully in 15.44s with 0 errors.

---

## Coverage Gaps & Integrity Check

- **Integrity Violation Assessment**: Inspected for hardcoded test results, facade implementations, or bypasses. None found. All calculations are dynamic and real APIs are implemented.
- **Coverage Gaps**:
  - D1 SQLite database migration execution against live D1 remote binding was not tested (requires Cloudflare credentials). Verified via syntax review.

---

## Recommendations for Worker (`m2_worker_1`)

1. Update `functions/api/dde.ts` line 43 to fetch latest `days` records:
   Use `ORDER BY trade_date DESC LIMIT ?` inside a subquery, or sort DESC and reverse the result array in TypeScript.
2. In `cron-worker/src/sources/eastmoney-dde.ts`, update `float_shares` assignment so daily traded volume is not conflated with free float shares.
