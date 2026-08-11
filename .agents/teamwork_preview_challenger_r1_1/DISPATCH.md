# Task Assignment: Challenger R1 - Promoter Logic & Unit/Integration Testing 1

## Objective
Empirically challenge and test the Event Promoter logic (`cron-worker/src/promoter.ts`) and D1 persistence query generation.

## Relevant Files
- Original Request: `e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md`
- Target Code: `cron-worker/src/promoter.ts`, `cron-worker/src/index.ts`

## Testing Guidelines
1. Read `e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md` and inspect `cron-worker/src/promoter.ts`.
2. Write unit/integration tests or test scripts to empirically verify:
   - Items with `relevanceScore >= 80` are correctly promoted.
   - Items with keywords (`并购`, `重组`, `政策`, `美联储决议`, `FOMC`, `利率决议`) are promoted regardless of score.
   - Low-score items (`score < 80`) without keywords are NOT promoted.
   - `transformToEventItem` correctly maps categories, impact scores, dates (`YYYY-MM-DD`), and JSON arrays (`relatedStocks`, `benefitedSectors`).
   - `transformToCalendarItem` correctly extracts macro/earnings dates and formats.
3. Run the tests / node scripts and document test outputs.
4. Create your report in `e:\aicode\qoder\finance\.agents\teamwork_preview_challenger_r1_1\handoff.md` with explicit Verdict: `APPROVE` or `REQUEST_CHANGES`.
