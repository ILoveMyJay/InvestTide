# Adversarial Challenge Report — Milestone 2 DDE Edge API & Persistence

## Challenge Summary

**Overall risk assessment**: **HIGH**
**Verdict**: **REJECT**

Empirical testing uncovered a critical query flaw in `functions/api/dde.ts`: when querying D1 historical DDE data for a specific stock with `days=N`, the SQL query sorts by `trade_date ASC LIMIT N`, which returns the **N oldest historical records** instead of the **N most recent trading days**. This causes the API to serve stale historical data from months ago and incorrect `summary.latestDate`.

---

## Challenges & Empirical Findings

### [HIGH] Challenge 1: `functions/api/dde.ts` D1 Query Returns Oldest N Days Instead of Most Recent N Days

- **Assumption challenged**: Querying `WHERE d.symbol = ? ORDER BY d.trade_date ASC LIMIT ?` retrieves the latest `days` of trading data in chronological order.
- **Attack scenario / Stress test**:
  - Seed `dde_indicators` and `fund_flow_daily` tables in D1 with 15 consecutive trading days (`2026-08-01` through `2026-08-15`).
  - Request `GET /api/dde?code=600519&days=5`.
  - Expected behavior: API returns the 5 most recent days (`2026-08-11` to `2026-08-15`) in ascending order, with `summary.latestDate = 2026-08-15`.
  - Actual behavior: API returned `['2026-08-01', '2026-08-02', '2026-08-03', '2026-08-04', '2026-08-05']` and `summary.latestDate = 2026-08-05`.
- **Blast radius**: As D1 stores more historical daily records, `GET /api/dde` will continue returning data starting from the earliest recorded date (e.g. 6 months ago), completely missing recent market trends and rendering the frontend DDX chart and summary status stale.
- **Suggested mitigation**:
  Modify the D1 SQL query in `functions/api/dde.ts` to fetch the top `N` records ordered by `trade_date DESC`, then reverse the resulting array in JavaScript, OR use a subquery:
  ```ts
  const stmt = DB.prepare(`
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
  `).bind(symbol, secid, days);
  ```

---

## Stress Test Results

| Test Scenario | Expected Behavior | Actual Behavior | Result |
|---|---|---|---|
| Quant order classification (`src/utils/dde.js`) | Correct threshold categorization (>1M, 20-100w, 4-20w, <4w) | Categorized correctly across all test cases | PASS |
| Control Rating 5 Tiers (`src/utils/dde.js`) | 5 control ratings assigned according to precedence rules | All 5 ratings ('震荡洗盘', '高度控盘', '主力建仓', '主力出货', '中性') verified | PASS |
| DDE Time-Series (`calculateDdeSeries`) | Accurately compute cumulative 3d/5d/10d DDX and reset continuous red count on non-positive DDX | Returned correct cumulative sums and reset red count on green days | PASS |
| `GET /api/dde` Live Fallback (No DB) | Fall back to EastMoney daykline live API and calculate DDE series | Returns `source: 'eastmoney_fallback'` with valid history & summary | PASS |
| `GET /api/dde` D1 Query (DB present) | Return N **most recent** days up to latest date | Returned N **oldest** days from DB (`2026-08-01`..`05` instead of `2026-08-11`..`15`) | **FAIL** |
| `GET /api/dashboard?type=dde_top` (No DB) | Fall back to EastMoney live market list ordered by DDX | Returns `topBuying` array conforming to contract | PASS |
| `GET /api/dashboard?type=dde_top` (D1 DB) | Query max date, join watchlist name, order by DDX DESC | Returns top buying stocks sorted by DDX DESC | PASS |
| `GET /api/dashboard?type=dde_signals` (No DB) | Fall back to EastMoney live signals with `continuousRedDays` | Returns `signals` array conforming to contract | PASS |
| `GET /api/dashboard?type=dde_signals` (D1 DB) | Query max date, filter `continuous_red_days >= min_red_days` | Filtered out non-matching stocks and ordered by red days DESC | PASS |
| D1 Batch SQL Construction (`cron-worker/src/index.ts`) | Batch 450 flow & DDE records in 400-statement chunks using `INSERT OR REPLACE` | Successfully inserted 450 records and updated existing keys without duplicates | PASS |

---

## Unchallenged Areas

- **Frontend Integration**: Out of scope for Milestone 2 (covered in Milestone 3).
- **EastMoney Third-party Upstream Rate Limiting**: Network latency and rate limits under high request volume not stress-tested against EastMoney servers.
