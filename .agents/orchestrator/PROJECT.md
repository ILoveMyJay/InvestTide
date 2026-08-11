# Project: StockScope Dynamic Data & Cloudflare D1 Integration

## Architecture
- **Data Ingestion (`cron-worker`)**: Scheduled Cloudflare Worker running `runCron()`. Fetches news from sources (wallstreetcn, eastmoney, cnbc, fred, marketwatch). Uses `filter.ts` for scoring and `promoter.ts` for event promotion (`relevanceScore >= 80` OR keywords `并购/重组/政策/美联储决议`). Saves items to `auto_events`, `events`, and `calendar_events` in Cloudflare D1 `stockscope-db`.
- **API Serverless Functions (`functions/api/`)**: Cloudflare Pages Functions accessing D1 (`env.DB`). Decoupled from static seed arrays. `events.ts` and `dashboard.ts` query D1 database first and format outputs with appropriate column name mappings and aggregations.
- **Frontend SPA (`src/`)**: React + Vite application. Fetches dynamic market data from Pages Functions APIs (`/api/events`, `/api/dashboard`, `/api/flash-news`, etc.). Cleaned of static default fallback arrays.

## Feature Inventory
Every feature from the Survey phase is assigned to a milestone.
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Cron Event Promoter & D1 Persistence | Upgrade cron-worker with promoter.ts, filter relevanceScore >= 80 or key keywords, write EventItem / CalendarItem to D1 events & calendar_events tables | M1 | ORIGINAL_REQUEST R1 |
| 2 | Pages Functions API Decoupling & D1 Priority | Refactor functions/api/events.ts and functions/api/dashboard.ts, uncouple SEED_EVENTS/SEED_CALENDAR, map D1 snake_case fields to camelCase props | M2 | ORIGINAL_REQUEST R2 |
| 3 | Frontend Hardcode Cleanup, Build & Pages Deploy | Clean residual static defaults in FedWatch, PCE, ImpactRadar, SectorMatrix; run npm run build; deploy to Cloudflare Pages via wrangler | M3 | ORIGINAL_REQUEST R3 |
| 4 | E2E Testing Suite & Validation | Build comprehensive end-to-end test suite testing cron ingestion, D1 persistence, API output, and frontend integration | M_E2E | ORIGINAL_REQUEST Acceptance Criteria |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M1: Cron Worker Event Promoter & Persistence | Upgrade cron-worker to extract high-impact news, filter, and write to D1 events and calendar_events | none | IN_PROGRESS |
| 2 | M2: Pages Functions Decoupling & D1 Priority | Refactor functions/api/events.ts and functions/api/dashboard.ts to query D1 dynamic data | M1 | DONE |
| 3 | M3: Frontend Decoupling, Build & Pages Deploy | Remove hardcoded fallbacks, verify Vite build, deploy via wrangler pages deploy, verify live endpoints | M2 | IN_PROGRESS |
| 4 | M_E2E: E2E Automated Test Suite | Requirement-driven test suite validating ingestion, D1, APIs, and build/deploy | none | IN_PROGRESS |

## Interface Contracts
### cron-worker ↔ Cloudflare D1 (`stockscope-db`)
- `events` table columns: `id`, `title`, `time`, `date`, `category`, `impact`, `score`, `summary`, `transmission_logic`, `related_stocks`, `source`, `source_level`, `source_url`, `link_verified`, `benefited_sectors`
- `calendar_events` table columns: `id`, `date`, `time`, `event`, `country`, `importance`, `forecast`, `previous`
- `auto_events` table columns: `id`, `title`, `content`, `source`, `source_url`, `published_at`, `category`, `relevance_score`, `keywords`, `impact`, `is_promoted`

### Pages Functions (`/api/events`, `/api/dashboard`) ↔ Frontend React Components
- `/api/events` returns `{ success: true, data: { events: EventItem[], calendar: CalendarItem[], annualCapExData: [...], pceData: [...], fedWatchData: {...} } }`
- `/api/dashboard?type=earnings` returns `{ success: true, data: Array<{ company, earningsDate, epsEstimate, epsActual }> }`
- `/api/dashboard?type=futures` returns `{ success: true, data: { contracts: [...], trendData: [...] } }`
- `/api/dashboard?type=macro` returns `{ success: true, data: { fedWatch: [...], pce: [...], cpi: [...], unemployment: [...] } }`
- `/api/dashboard?type=auto-news` returns `{ success: true, data: Array<{ title, content, score, publishedAt, sourceUrl, keywords: [...] }> }`

## Code Layout
- `cron-worker/src/index.ts`, `cron-worker/src/promoter.ts`, `cron-worker/src/filter.ts`
- `functions/api/events.ts`, `functions/api/dashboard.ts`
- `src/components/events/FedWatchProbabilityPanel.jsx`, `src/components/events/PceTrackerPanel.jsx`, `src/components/events/ImpactRadarChart.jsx`, `src/components/events/SectorTransmissionMatrix.jsx`
