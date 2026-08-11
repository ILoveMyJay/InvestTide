# Cloudflare Pages Functions & API Endpoints Investigation for Requirement R2

## Overview & Scope
This document presents the detailed findings from investigating Cloudflare Pages Functions and API endpoints (`functions/api/events.ts`, `functions/api/dashboard.ts`, and related API routes/schema) for **Requirement R2**:
> 重构 `functions/api/events.ts` 与 `functions/api/dashboard.ts`，解除对静态 `SEED_EVENTS` / `SEED_CALENDAR` 等数组的硬依赖。当 D1 数据库存在记录时，优先全量返回 D1 中的动态数据。

---

## 1. Schema & Table Structure Verification (`schema.sql`)

The D1 database contains the following relevant tables for R2 and dashboard API endpoints:

### 1.1 `events` (Major Events Table)
- `id` (TEXT PRIMARY KEY) - e.g. `'evt-013'` or generated ID
- `title` (TEXT NOT NULL)
- `time` (TEXT NOT NULL) - e.g. `'2026-08-06 20:00'`
- `date` (TEXT NOT NULL) - e.g. `'2026-08-06'`
- `category` (TEXT NOT NULL) - `'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma'`
- `impact` (TEXT NOT NULL) - `'positive' | 'negative' | 'neutral'`
- `score` (INTEGER NOT NULL) - 1..5
- `summary` (TEXT NOT NULL)
- `transmission_logic` (TEXT NOT NULL)
- `related_stocks` (TEXT DEFAULT '[]') - JSON array of stock tickers
- `source` (TEXT)
- `source_level` (TEXT) - `'L1' | 'L2'`
- `source_url` (TEXT)
- `link_verified` (INTEGER DEFAULT 0) - `0` or `1`
- `benefited_sectors` (TEXT DEFAULT '[]') - JSON array of sector names
- `created_at` (TEXT DEFAULT (datetime('now')))
- `updated_at` (TEXT DEFAULT (datetime('now')))

### 1.2 `calendar_events` (Financial Calendar Table)
- `id` (TEXT PRIMARY KEY) - e.g. `'cal-7'`
- `date` (TEXT NOT NULL) - e.g. `'2026-08-10'`
- `time` (TEXT NOT NULL) - e.g. `'20:30'` or `'全天'`
- `event` (TEXT NOT NULL)
- `country` (TEXT NOT NULL) - e.g. `'美国'`, `'A股'`, `'美股'`
- `importance` (TEXT DEFAULT 'high')
- `forecast` (TEXT)
- `previous` (TEXT)
- `created_at` (TEXT DEFAULT (datetime('now')))

### 1.3 `auto_events` (Auto-collected News Table written by Cron Worker)
- `id` (TEXT PRIMARY KEY)
- `title` (TEXT NOT NULL)
- `content` (TEXT)
- `source` (TEXT NOT NULL)
- `source_url` (TEXT)
- `published_at` (TEXT NOT NULL)
- `category` (TEXT DEFAULT 'general')
- `relevance_score` (INTEGER DEFAULT 0)
- `keywords` (TEXT DEFAULT '[]')
- `impact` (TEXT DEFAULT 'neutral')
- `is_promoted` (INTEGER DEFAULT 0)
- `created_at` (TEXT DEFAULT (datetime('now')))

### 1.4 `earnings_tracker` (Tech Giants Earnings Table)
- `id` (INTEGER PRIMARY KEY AUTOINCREMENT)
- `symbol` (TEXT NOT NULL)
- `company_name` (TEXT NOT NULL)
- `report_date` (TEXT)
- `fiscal_quarter` (TEXT)
- `eps_estimate` (REAL), `eps_actual` (REAL)
- `revenue_estimate` (REAL), `revenue_actual` (REAL)
- `guidance` (TEXT), `status` (TEXT DEFAULT 'upcoming')

### 1.5 `futures_positioning` (Citic Futures Position Table)
- `trade_date`, `contract_code`, `member_name`, `long_volume`, `short_volume`, `net_position`, `long_change`, `short_change`

### 1.6 `macro_indicators` (Macro Economic Snapshot Table)
- `id`, `indicator_type`, `data_json`, `period`, `updated_at`

---

## 2. Detailed Findings: `functions/api/events.ts`

### 2.1 Static Seed Arrays Identified
1. **`SEED_EVENTS`** (`functions/api/events.ts:143-350`): Array of 12 static `EventItem` objects (evt-013, evt-012, evt-011, evt-010, evt-009, evt-007, evt-008, evt-001, evt-002, evt-003, evt-004, evt-006).
2. **`SEED_CALENDAR`** (`functions/api/events.ts:352-358`): Array of 5 static `CalendarItem` objects (cal-7, cal-6, cal-3, cal-4, cal-5).
3. Static Reference Constants: `annualCapExData` (lines 69-114), `pceData` (lines 117-130), `fedWatchData` (lines 133-139).

### 2.2 Flaws in Existing Implementation (`events.ts`)
1. **Coupled Auto-Seeding Trigger (`lines 489-495`)**:
   ```typescript
   if ((!eventRows || eventRows.length === 0) && (!calendarRows || calendarRows.length === 0)) {
     await seedEvents(DB);
     await seedCalendar(DB);
     ...
   }
   ```
   - **Problem**: If `events` table has rows (e.g. populated by `cron-worker` Event Promoter or manual POST), but `calendar_events` table is empty, `seedCalendar(DB)` is **never executed**. The calendar response will be returned as an empty array `[]` instead of auto-seeding default calendar events.
2. **Database Property Mapping**:
   - `events` table stores snake_case columns (`transmission_logic`, `related_stocks`, `source_level`, `source_url`, `link_verified`, `benefited_sectors`).
   - `rowToEvent` function correctly converts snake_case to camelCase:
     - `transmissionLogic: row.transmission_logic`
     - `relatedStocks: parseJsonField(row.related_stocks)`
     - `sourceLevel: row.source_level`
     - `sourceUrl: row.source_url`
     - `linkVerified: Number(row.link_verified) === 1 ? 1 : 0`
     - `benefitedSectors: parseJsonField(row.benefited_sectors)`
3. **Requirement R2 Refactoring Goals for `events.ts`**:
   - Decouple seed initialization so `events` and `calendar_events` check for empty state **independently**.
   - Ensure dynamic data in D1 `events` (including high-relevance events written by `cron-worker`) is queried and returned in full.
   - Retain fallback handling when `DB` binding is absent (local dev mode).

### 2.3 Precise SQL Queries for `events.ts`
```sql
-- Query 1: Fetch all events ordered by date and time descending
SELECT id, title, time, date, category, impact, score, summary, 
       transmission_logic, related_stocks, source, source_level, source_url, 
       link_verified, benefited_sectors, created_at, updated_at
FROM events 
ORDER BY date DESC, time DESC;

-- Query 2: Fetch calendar events ordered by date and time ascending
SELECT id, date, time, event, country, importance, forecast, previous, created_at
FROM calendar_events 
ORDER BY date ASC, time ASC;
```

---

## 3. Detailed Findings: `functions/api/dashboard.ts`

### 3.1 Hardcoded / Mismatched Property Issues Identified
Currently, `functions/api/dashboard.ts` executes simple raw SQL queries (`SELECT * FROM table`), returning database snake_case fields. However, frontend React components expect specific property names or aggregated structures:

1. **`type=earnings` (`EarningsTracker.jsx`)**:
   - SQL Query: `SELECT * FROM earnings_tracker WHERE status IN ('upcoming', 'reported') ORDER BY report_date ASC`
   - **Mismatch**: D1 returns `company_name`, `report_date`, `eps_estimate`, `eps_actual`, `revenue_estimate`, `revenue_actual`.
   - **Frontend Requirement**: `EarningsTracker.jsx` accesses `item.company`, `item.earningsDate` (or `item.report_date`), `item.epsEstimate`, `item.epsActual`, `item.revenueEstimate`, `item.revenueActual`.
   - **Fix Requirement**: Map database rows to include camelCase property aliases:
     ```typescript
     company: row.company_name,
     company_name: row.company_name,
     earningsDate: row.report_date,
     report_date: row.report_date,
     epsEstimate: row.eps_estimate,
     epsActual: row.eps_actual,
     revenueEstimate: row.revenue_estimate,
     revenueActual: row.revenue_actual,
     ```

2. **`type=futures` (`FuturesPositioning.jsx`)**:
   - SQL Query: `SELECT * FROM futures_positioning ORDER BY trade_date DESC LIMIT 35`
   - **Mismatch**: D1 returns a flat array of rows. `FuturesPositioning.jsx` expects an object with `{ contracts: [...], trendData: [...] }`.
   - **Fix Requirement**: Transform the database rows into the structure expected by the frontend:
     - `contracts`: Latest trade_date contracts grouped by `contract_code` (`code`, `longPosition`, `shortPosition`, `netPosition`, `longChange`, `shortChange`).
     - `trendData`: Aggregate net positions by `trade_date` formatted as `[{ date, netPosition }]`.

3. **`type=macro` (`MacroIndicators.jsx`)**:
   - SQL Query: `SELECT * FROM macro_indicators WHERE id IN (SELECT MAX(id) FROM macro_indicators GROUP BY indicator_type) ORDER BY id DESC`
   - **Mismatch**: D1 stores JSON strings in `data_json`. `MacroIndicators.jsx` expects an object `{ fedWatch: {...}, pce: {...}, cpi: {...}, unemployment: {...}, lastUpdated: '...' }`.
   - **Fix Requirement**: Parse `data_json` for each `indicator_type` and aggregate them into the structured response object.

4. **`type=auto-news` (`AutoNewsFeed.jsx`)**:
   - SQL Query: `SELECT * FROM auto_events WHERE relevance_score >= ? ORDER BY relevance_score DESC, published_at DESC LIMIT 50`
   - **Mismatch**: D1 returns `relevance_score`, `published_at`, `source_url`, `keywords` (JSON string). `AutoNewsFeed.jsx` reads `item.score`, `item.publishedAt`, `item.sourceUrl`, `item.sourceCode`, `item.keywords` (array).
   - **Fix Requirement**: Format each item:
     ```typescript
     score: row.relevance_score,
     publishedAt: row.published_at,
     sourceUrl: row.source_url,
     sourceCode: row.source,
     keywords: parseJsonField(row.keywords),
     ```

---

## 4. Proposed Restructuring & Logic for Implementer

### 4.1 Refactored `functions/api/events.ts` Execution Flow
1. Check `context.env.DB`:
   - If `!DB`, return `buildGetResponse(SEED_EVENTS, SEED_CALENDAR)` with fallback headers.
2. Query D1 `events`:
   - `SELECT * FROM events ORDER BY date DESC, time DESC`.
   - If `eventRows.length === 0`: call `seedEvents(DB)` and re-query `events`.
3. Query D1 `calendar_events`:
   - `SELECT * FROM calendar_events ORDER BY date ASC, time ASC`.
   - If `calendarRows.length === 0`: call `seedCalendar(DB)` and re-query `calendar_events`.
4. Map `eventRows` with `rowToEvent` and `calendarRows` with `rowToCalendar`.
5. Return standard JSON response `{ success: true, updatedAt, liveStatus, events, annualCapExData, pceData, fedWatchData, calendar }`.

### 4.2 Refactored `functions/api/dashboard.ts` Execution Flow
1. Check `context.env.DB`:
   - If `!DB`, return empty arrays/objects per `type`.
2. Process `type` parameter:
   - `earnings`: Select from `earnings_tracker`, map snake_case to camelCase property aliases.
   - `futures`: Select from `futures_positioning`, transform flat rows into `{ contracts, trendData }`.
   - `macro`: Select from `macro_indicators`, parse `data_json` per `indicator_type`, construct `{ fedWatch, pce, cpi, unemployment, lastUpdated }`.
   - `auto-news`: Select from `auto_events`, map `relevance_score` to `score`, `published_at` to `publishedAt`, `source_url` to `sourceUrl`, and parse `keywords`.
   - `cron-logs`: Select top 10 from `cron_logs`.

---

## 5. Summary Matrix of Required Restructuring

| Endpoint | Target D1 Table(s) | Current Issue / Mismatch | Proposed Fix & Restructuring |
|---|---|---|---|
| `GET /api/events` | `events`, `calendar_events` | Seed logic coupled: if one table is empty but the other is not, empty table is never seeded. | Decouple seeding for `events` and `calendar_events`. Query and return full dynamic D1 data. |
| `GET /api/dashboard?type=earnings` | `earnings_tracker` | Column names are snake_case (`company_name`, `report_date`, `eps_estimate`), frontend expects camelCase (`company`, `earningsDate`, `epsEstimate`). | Map rows to provide dual camelCase/snake_case properties. |
| `GET /api/dashboard?type=futures` | `futures_positioning` | Returns flat row array, frontend expects `{ contracts, trendData }`. | Aggregate flat rows into `{ contracts, trendData }`. |
| `GET /api/dashboard?type=macro` | `macro_indicators` | `data_json` is unparsed string per indicator_type, frontend expects `{ fedWatch, pce, cpi, unemployment }`. | Parse `data_json` and construct consolidated macro object. |
| `GET /api/dashboard?type=auto-news` | `auto_events` | Column names are `relevance_score`, `published_at`, `source_url`, frontend expects `score`, `publishedAt`, `sourceUrl`. | Map `relevance_score` -> `score`, `published_at` -> `publishedAt`, `source_url` -> `sourceUrl`. |
