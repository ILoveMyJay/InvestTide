# Review Report — Milestone 2 Dashboard API & Cron Worker Persistence

## Review Summary

**Verdict**: APPROVE

**Scope**: Code review of Milestone 2 Dashboard API (`functions/api/dashboard.ts`) and Cron Worker Persistence (`cron-worker/src/sources/eastmoney-dde.ts`, `cron-worker/src/index.ts`).

**Key Assessments**:
1. **`type=dde_top` & `type=dde_signals` Queries**: The SQL queries in `functions/api/dashboard.ts` correctly fetch the latest trading date (`MAX(trade_date)`), join with `watchlist` for optional stock names, filter by `continuous_red_days >= min_red_days`, and sort by `ddx DESC` / `continuous_red_days DESC`. Parameters are safely bound and sanitized.
2. **Live Fallback Handling**: Both `dde_top` and `dde_signals` include multi-tiered smooth fallback logic. When Cloudflare D1 is unbound or returns empty results, the API seamlessly calls EastMoney live APIs (`push2.eastmoney.com`), preventing crashes or blank screens on the frontend.
3. **D1 Batch Writing (`writeDdeAndFundFlow`)**: `cron-worker/src/index.ts` correctly constructs batch prepared statements for `fund_flow_daily` and `dde_indicators` and chunks them into 400-statement batches (`db.batch`).
4. **Cron Execution**: `cron-worker/src/index.ts` integrates `isStale(..., 12)` check to avoid redundant fetches, calls `fetchEastmoneyDde(30)` for key A-share stocks, and logs execution telemetry to `cron_logs`.
5. **Integrity & Build Verification**: No hardcoded test shortcuts, facades, or integrity violations were found. `npm run build` completed cleanly in 17.53s with 0 errors; `npx tsc --noEmit` passed cleanly in `cron-worker`.

---

## Detailed Findings

### Minor / Advisory Findings

#### 1. [Minor] D1 Query Stock Name Join (`functions/api/dashboard.ts`)
- **Where**: `functions/api/dashboard.ts:271-274`, `365-368`
- **What**: The D1 query uses `LEFT JOIN watchlist w ON d.symbol = w.symbol` to fetch stock names (`w.name`).
- **Why**: `dde_indicators` table does not store stock names (`name`), and `watchlist` table only contains stocks saved in the user's watchlist. If a stock is in `dde_indicators` but not in `watchlist`, `w.name` evaluates to `null`, causing the API response to fall back to `name: r.symbol` (showing stock code instead of stock name).
- **Suggestion**: In future iterations, consider including stock names in `DEFAULT_SYMBOLS` or adding a `name` column to `dde_indicators` during ingestion.

#### 2. [Minor] D1 Batch Chunk Size Scale Consideration (`cron-worker/src/index.ts`)
- **Where**: `cron-worker/src/index.ts:342-345`
- **What**: `writeDdeAndFundFlow` uses `chunkSize = 400` for `db.batch()`.
- **Why**: For 14 stocks x 30 days = 840 statements (3 chunks), this works fine. However, if `DEFAULT_SYMBOLS` scales up to 50+ stocks (3000+ statements), a chunk size of 400 with 20 bound parameters per statement (8,000 parameters per batch) may approach SQLite/Cloudflare D1 batch parameter limits.
- **Suggestion**: Consider reducing `chunkSize` from 400 to 100-128 statements for enhanced production safety across arbitrary batch sizes.

---

## Verified Claims

- [Claim 1] `type=dde_top` returns Top20 main fund net buying list sorted by DDX → verified via code inspection of `functions/api/dashboard.ts:259-349` → **PASS**
- [Claim 2] `type=dde_signals` filters `continuous_red_days >= min_red_days` sorted by red days and DDX → verified via code inspection of `functions/api/dashboard.ts:351-452` → **PASS**
- [Claim 3] Live fallback handles unbound D1 and empty DB gracefully without throwing errors → verified via fallback path inspection → **PASS**
- [Claim 4] `cron-worker` batch writes to `fund_flow_daily` and `dde_indicators` with `db.batch()` → verified via code inspection of `cron-worker/src/index.ts:294-350` → **PASS**
- [Claim 5] TypeScript and Vite build complete with 0 errors → verified via `npm run build` and `npx tsc --noEmit` → **PASS**

---

## Coverage Gaps

- **Live EastMoney Rate Limiting**: Extreme network latency or HTTP 429 from EastMoney fallback endpoints under high concurrent requests was not tested against live network failure mocks. Risk level: LOW. Recommendation: Accept risk (handled by `try/catch` and empty fallback response).

---

## Unverified Items

- None. All implementation files in scope have been inspected and verified.
