## 2026-08-07T13:20:49Z

<USER_REQUEST>
You are worker_m2 (role: teamwork_preview_worker, Worker for Milestone R2).
Your working directory is: e:\aicode\qoder\finance\.agents\worker_m2

Task & Instructions:
1. Read the following context files:
   - e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md
   - e:\aicode\qoder\finance\.agents\sub_orch_m2\SCOPE.md
   - e:\aicode\qoder\finance\.agents\explorer_2\handoff.md
   - e:\aicode\qoder\finance\.agents\explorer_2\analysis.md

2. Implement the refactoring in:
   - `functions/api/events.ts`
   - `functions/api/dashboard.ts`

Specific Refactoring Requirements:
A. `functions/api/events.ts`:
   - Decouple auto-seeding checks:
     - Check `events` table independently. If 0 rows, call `seedEvents(DB)` and re-query.
     - Check `calendar_events` table independently. If 0 rows, call `seedCalendar(DB)` and re-query.
     - Do NOT require both tables to be empty at the same time.
   - Ensure dynamic data in D1 `events` and `calendar_events` is loaded, mapped with camelCase properties, JSON arrays parsed (`related_stocks`, `benefited_sectors`), and returned in full.
   - Preserve fallback when `env.DB` is absent.

B. `functions/api/dashboard.ts`:
   - `type=earnings`: Map `earnings_tracker` row fields (`company_name` -> `company` & `company_name`, `report_date` -> `earningsDate` & `report_date`, `eps_estimate` -> `epsEstimate` & `eps_estimate`, `eps_actual` -> `epsActual` & `eps_actual`, `revenue_estimate` -> `revenueEstimate` & `revenue_estimate`, `revenue_actual` -> `revenueActual` & `revenue_actual`).
   - `type=futures`: Query `futures_positioning`. Group flat rows into `{ contracts: [...], trendData: [...] }` matching what `FuturesPositioning.jsx` expects.
   - `type=macro`: Query `macro_indicators`. Parse `data_json` string for each indicator (`fed_watch` / `fedWatch`, `pce`, `cpi`, `unemployment`) and return `{ fedWatch, pce, cpi, unemployment, lastUpdated }`.
   - `type=auto-news`: Query `auto_events`. Map D1 column names: `relevance_score` -> `score`, `published_at` -> `publishedAt`, `source_url` -> `sourceUrl`, `source` -> `sourceCode`, parse `keywords` JSON array.
   - `type=cron-logs`: Query `cron_logs` order by created_at DESC limit 10.

3. Verify your implementation by running type check or `npm run build`.

4. Document all changes and build/verify outputs in `e:\aicode\qoder\finance\.agents\worker_m2\handoff.md`. Send a message to parent when done.

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

</USER_REQUEST>
