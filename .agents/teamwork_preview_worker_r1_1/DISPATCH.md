# Task Assignment: Worker R1 Implementation

## Objective
Implement Requirement R1 (Cron Worker Event Promoter & D1 Persistence) for `stockscope-cron`.

## Relevant Context & Documentation
- Original User Request: `e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md`
- Project Master Plan: `e:\aicode\qoder\finance\.agents\orchestrator\PROJECT.md`
- Milestone Scope: `e:\aicode\qoder\finance\.agents\sub_orch_m1\SCOPE.md`
- Technical Analysis & Detailed Code Spec: `e:\aicode\qoder\finance\.agents\explorer_1\analysis.md`
- Explorer Handoff: `e:\aicode\qoder\finance\.agents\explorer_1\handoff.md`

## Required Actions
1. Read `e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md` and `e:\aicode\qoder\finance\.agents\explorer_1\analysis.md`.
2. Create `cron-worker/src/promoter.ts`:
   - Define `EventItemRecord` and `CalendarItemRecord` interfaces matching D1 schema.
   - Implement `isPromotedEvent(item: ScoredNewsItem): boolean`: checks `item.relevanceScore >= 80` OR keywords (`并购`, `重组`, `政策`, `美联储决议`, `FOMC`, `利率决议`).
   - Implement `transformToEventItem(item: ScoredNewsItem)` and `transformToCalendarItem(item: ScoredNewsItem)` with proper field mappings, date formatting (`YYYY-MM-DD`, `HH:mm`), transmission logic generation, sector tagging, and source level classification (`L1`/`L2`).
   - Implement `writePromotedEvents(db: D1Database, items: ScoredNewsItem[])`: uses `db.batch()` to insert into `events` and `calendar_events`. Handles batching properly for D1.
3. Update `cron-worker/src/index.ts`:
   - Import `writePromotedEvents` from `./promoter`.
   - Update `writeAutoEvents` SQL statement to set `is_promoted` column (`1` if promoted, `0` otherwise).
   - In `runCron`, invoke `writeAutoEvents` and `writePromotedEvents`, logging the number of events/calendar items added.
4. Run build verification:
   - Run `npx tsc --noEmit` in directory `e:\aicode\qoder\finance\cron-worker`.
   - Ensure 0 compilation errors.
5. Create handoff report in your working directory (`e:\aicode\qoder\finance\.agents\teamwork_preview_worker_r1_1\handoff.md`) with build results.

## Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
