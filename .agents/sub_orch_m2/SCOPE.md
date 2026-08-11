# Scope: Milestone R2 (Pages Functions Decoupling & D1 Database Priority)

## Architecture & Goals
- Refactor `functions/api/events.ts`:
  1. Decouple seed check logic so `events` table and `calendar_events` table are checked independently for 0-length rows.
  2. When D1 contains records, return 100% dynamic data from D1.
  3. Ensure `rowToEvent` and `rowToCalendar` map snake_case to camelCase and parse JSON arrays (`related_stocks`, `benefited_sectors`).
- Refactor `functions/api/dashboard.ts`:
  1. `type=earnings`: Map snake_case database columns (`company_name`, `report_date`, `eps_estimate`, `eps_actual`, `revenue_estimate`, `revenue_actual`) to include camelCase property aliases (`company`, `earningsDate`, `epsEstimate`, `epsActual`, `revenueEstimate`, `revenueActual`).
  2. `type=futures`: Transform flat `futures_positioning` D1 row array into aggregated object `{ contracts: [...], trendData: [...] }`.
  3. `type=macro`: Select `macro_indicators`, parse `data_json` string for each `indicator_type`, construct consolidated object `{ fedWatch: {...}, pce: {...}, cpi: {...}, unemployment: {...}, lastUpdated: '...' }`.
  4. `type=auto-news`: Select `auto_events` where `relevance_score >= ?`, map `relevance_score` to `score`, `published_at` to `publishedAt`, `source_url` to `sourceUrl`, parse `keywords` JSON array.
  5. `type=cron-logs`: Select top 10 logs from `cron_logs`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 2 | Pages Functions API Decoupling & D1 Priority | Refactor functions/api/events.ts and functions/api/dashboard.ts | M2 | ORIGINAL_REQUEST R2 |

## Milestones & Work Items
| # | Work Item | Targets | Dependencies | Status |
|---|-----------|---------|--------------|--------|
| 1 | Implementation | `functions/api/events.ts`, `functions/api/dashboard.ts` | none | DONE |
| 2 | Code Review | Reviewer 1 & Reviewer 2 verification | Item 1 | DONE |
| 3 | Challenger Verification | Challenger 1 & Challenger 2 D1 schema check | Item 1 | DONE |
| 4 | Integrity Audit | Forensic Auditor check | Item 1 | DONE |

## Interface Contracts
- `/api/events`: `{ success: true, data: { events: EventItem[], calendar: CalendarItem[], annualCapExData: [...], pceData: [...], fedWatchData: {...} } }`
- `/api/dashboard?type=earnings`: `{ success: true, data: Array<{ company, earningsDate, epsEstimate, epsActual, revenueEstimate, revenueActual, ... }> }`
- `/api/dashboard?type=futures`: `{ success: true, data: { contracts: Array<{ code, longPosition, shortPosition, netPosition, longChange, shortChange }>, trendData: Array<{ date, netPosition }> } }`
- `/api/dashboard?type=macro`: `{ success: true, data: { fedWatch: [...], pce: [...], cpi: [...], unemployment: [...], lastUpdated: string } }`
- `/api/dashboard?type=auto-news`: `{ success: true, data: Array<{ id, title, content, source, sourceUrl, publishedAt, category, score, keywords: string[], impact }> }`
