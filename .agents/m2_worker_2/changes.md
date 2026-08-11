# Milestone 2 Bug Remediation Changes Report

## Overview
Remediated the two issues identified during Gate Check in Milestone 2:
1. Fixed D1 SQL query sorting in `functions/api/dde.ts`.
2. Fixed `float_shares` computation in `cron-worker/src/sources/eastmoney-dde.ts`.

---

## Detailed File Changes

### 1. `functions/api/dde.ts`
- **Issue**: SQL query ordered by `d.trade_date ASC LIMIT ?`, which returned the oldest N historical records from D1 instead of the most recent N trading days.
- **Fix**: Updated SQL query to `ORDER BY d.trade_date DESC LIMIT ?`.
- **Sorting**: Added `const sortedRows = [...rows].reverse();` to reverse the array back to ascending chronological order (`trade_date ASC`) before returning `history` and `summary.latestDate` to the frontend caller.
- **Impact**: Ensures that the latest market data is returned to the frontend K-line chart and summary card.

### 2. `cron-worker/src/sources/eastmoney-dde.ts`
- **Issue**: `float_shares` was calculated as `totalTurnover / closePrice`, which produced daily traded share volume (成交股数) rather than free float shares (自由流通股本).
- **Fix**: Fetched stock quote metrics (`f84` free float shares count and `f85` free float market cap) from EastMoney API (`https://push2.eastmoney.com/api/qt/stock/get?secid=${target.secid}&fields=f84,f85`).
- **Calculation**: Set `float_shares` to `f84` if available (> 0), or `f85 / closePrice` if free float cap is returned, defaulting to `0` if unavailable.
- **Impact**: Correctly stores actual circulating free float share count in D1 database instead of daily traded volume.

---

## Verification
- **Empirical Test Suite**: Executed `npx tsx .agents/m2_challenger_2/empirical_test.ts`
  - Result: 51 / 51 assertions PASSED, 0 FAILED.
- **Build Verification**: Executed `npm run build`
  - Result: Built successfully in 13.97s with 0 errors.
