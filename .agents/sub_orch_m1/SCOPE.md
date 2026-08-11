# Scope: Milestone R1 (Cron Worker Event Promoter & D1 Persistence)

## Architecture
- `cron-worker/src/promoter.ts`: Event Promoter engine. Identifies news items with `relevanceScore >= 80` OR matching high-impact keywords (`并购`, `重组`, `政策`, `美联储决议`, `FOMC`, `利率决议`). Converts `ScoredNewsItem` into `EventItem` and `CalendarItem` records. Performs batch insertion into D1 `events` and `calendar_events` tables.
- `cron-worker/src/index.ts`: Integrates `promoter.ts` into `runCron()`. Updates `writeAutoEvents` to include `is_promoted` column (set to 1 for promoted items, 0 otherwise) and invokes `writePromotedEvents`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Cron Worker Event Promoter & D1 Persistence | Upgrade cron-worker with promoter.ts, filter relevanceScore >= 80 or key keywords, write EventItem / CalendarItem to D1 events & calendar_events tables | R1 (M1) | ORIGINAL_REQUEST R1 |

## Sub-Milestone Execution Plan
| # | Step | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | Implementation | Create promoter.ts, update index.ts, verify TypeScript build | none | PLANNED |
| 2 | Code & Build Review | Review code quality, type safety, build correctness (2 Reviewers) | Step 1 | PLANNED |
| 3 | Verification & Stress Testing | Test promoter filtering logic & D1 persistence (2 Challengers) | Step 1 | PLANNED |
| 4 | Forensic Integrity Audit | Run forensic audit checks on implementation (1 Auditor) | Step 1-3 | PLANNED |

## Interface Contracts
### cron-worker ↔ Cloudflare D1 (`stockscope-db`)
- `events` table columns: `id`, `title`, `time`, `date`, `category`, `impact`, `score`, `summary`, `transmission_logic`, `related_stocks`, `source`, `source_level`, `source_url`, `link_verified`, `benefited_sectors`
- `calendar_events` table columns: `id`, `date`, `time`, `event`, `country`, `importance`, `forecast`, `previous`
- `auto_events` table columns: `id`, `title`, `content`, `source`, `source_url`, `published_at`, `category`, `relevance_score`, `keywords`, `impact`, `is_promoted`

## Code Layout
- `cron-worker/src/promoter.ts` (New file)
- `cron-worker/src/index.ts` (Modified)
