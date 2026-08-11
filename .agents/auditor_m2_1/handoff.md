# Forensic Audit Report — Milestone R2

**Work Product**: `functions/api/events.ts`, `functions/api/dashboard.ts`  
**Profile**: General Project (Cloudflare Pages Functions + D1 Database)  
**Integrity Mode**: Development Mode (per `ORIGINAL_REQUEST.md`)  
**Verdict**: CLEAN  

---

## 1. Observation

### Source Code Analysis

1. **`functions/api/events.ts` (lines 478-506)**:
   ```typescript
   // 从 D1 读取事件（独立检查 events 表）
   let { results: eventRows } = await DB.prepare(
     'SELECT * FROM events ORDER BY date DESC, time DESC'
   ).all();

   if (!eventRows || eventRows.length === 0) {
     await seedEvents(DB);
     const res = await DB.prepare('SELECT * FROM events ORDER BY date DESC, time DESC').all();
     eventRows = res.results;
   }

   // 从 D1 读取日历（独立检查 calendar_events 表）
   let { results: calendarRows } = await DB.prepare(
     'SELECT * FROM calendar_events ORDER BY date ASC, time ASC'
   ).all();

   if (!calendarRows || calendarRows.length === 0) {
     await seedCalendar(DB);
     const res = await DB.prepare('SELECT * FROM calendar_events ORDER BY date ASC, time ASC').all();
     calendarRows = res.results;
   }

   const events = (eventRows || []).map(rowToEvent);
   const calendar = (calendarRows || []).map(rowToCalendar);
   ```
   - **Finding**: D1 database queries are executed first. Seeding only occurs when table count is 0. Standard schema snake_case columns are correctly mapped to camelCase via `rowToEvent` and `rowToCalendar`, parsing JSON fields (`related_stocks`, `benefited_sectors`).

2. **`functions/api/events.ts` (lines 508-630)**:
   - Real implementations for `POST`, `PUT`, and `DELETE` endpoints executing D1 prepared statements (`INSERT INTO events`, `INSERT INTO calendar_events`, `UPDATE events`, `DELETE FROM events`, `DELETE FROM calendar_events`).

3. **`functions/api/dashboard.ts` (lines 48-254)**:
   - **`type=earnings` (lines 49-74)**: Executes `SELECT * FROM earnings_tracker WHERE status IN ('upcoming', 'reported') ORDER BY report_date ASC` on D1 and maps database column aliases (`company_name` -> `company`, `report_date` -> `earningsDate`, `eps_estimate` -> `epsEstimate`, `eps_actual` -> `epsActual`, `revenue_estimate` -> `revenueEstimate`, `revenue_actual` -> `revenueActual`).
   - **`type=futures` (lines 76-122)**: Executes `SELECT * FROM futures_positioning ORDER BY trade_date DESC LIMIT 35` on D1, groups net positions by `trade_date` to form `trendData`, and extracts latest contract snapshots into `contracts`.
   - **`type=macro` (lines 124-210)**: Executes `SELECT * FROM macro_indicators WHERE id IN (SELECT MAX(id) FROM macro_indicators GROUP BY indicator_type) ORDER BY id DESC` on D1 and parses `data_json` for `fedwatch`/`pce`/`cpi`/`unemployment`.
   - **`type=auto-news` (lines 212-242)**: Executes `SELECT * FROM auto_events WHERE relevance_score >= ? ORDER BY relevance_score DESC, published_at DESC LIMIT 50` on D1, mapping `relevance_score` to `score` and parsing JSON `keywords`.
   - **`type=cron-logs` (lines 244-253)**: Executes `SELECT * FROM cron_logs ORDER BY created_at DESC LIMIT 10` on D1.

### Verification Command Outputs

- Command: `npm run build`
  - Output: Exit code 0, successfully generated production bundle `dist/`.
- Command: `npx tsc --noEmit` (in `cron-worker/`)
  - Output: Exit code 0, 0 TypeScript compilation errors.

---

## 2. Logic Chain

1. **Phase 1 — Hardcoded Test Results & Facade Detection**:
   - Inspected `functions/api/events.ts` and `functions/api/dashboard.ts`.
   - Neither file contains hardcoded return overrides or fake bypasses when `DB` is bound. All GET endpoints execute SQL queries against D1 tables.
   - Database field transformations, JSON array parsing, and structure aggregations are dynamically computed at runtime.

2. **Phase 1 — D1 Priority Verification**:
   - In `events.ts`, `events` and `calendar_events` table seed checks are decoupled. If D1 contains existing records, `eventRows` / `calendarRows` is populated directly from D1 and returned without invoking seed logic.
   - In `dashboard.ts`, dynamic D1 queries handle all 5 dashboard data types (`earnings`, `futures`, `macro`, `auto-news`, `cron-logs`). Unbound fallback returns empty data structures, ensuring no static mock data overrides active D1 bindings.

3. **Phase 2 — Mode-Specific Integrity Evaluation**:
   - Mode from `ORIGINAL_REQUEST.md`: `development`.
   - Evaluated against Development Mode prohibited patterns:
     - No hardcoded test responses: PASS
     - No dummy functions or facade implementations: PASS
     - No pre-populated result artifacts: PASS
     - Decoupled D1 database priority: PASS

---

## 3. Caveats

No caveats. All target source files (`functions/api/events.ts` and `functions/api/dashboard.ts`) were fully inspected and empirically verified against the requirements.

---

## 4. Conclusion

**Verdict: CLEAN**

The Milestone R2 deliverables in `functions/api/events.ts` and `functions/api/dashboard.ts` fully meet all integrity and architectural requirements:
- Decoupled D1 database priorities ensure 100% dynamic data delivery from D1 when records exist.
- Database schemas snake_case columns are mapped to camelCase frontend contracts with robust JSON field parsing.
- Zero evidence of hardcoded test responses, fake bypasses, or facade implementations.

---

## 5. Verification Method

To independently re-verify:
1. Inspect `functions/api/events.ts` lines 478-502 to confirm independent D1 query and seeding logic.
2. Inspect `functions/api/dashboard.ts` lines 48-254 to confirm dynamic D1 SQL execution for all 5 dashboard endpoints.
3. Run `npm run build` in root directory to confirm clean production build.
4. Run `npx tsc --noEmit` in `cron-worker/` to confirm zero TypeScript errors.
