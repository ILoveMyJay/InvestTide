# E2E Test Infra: StockScope Dynamic Data & Cloudflare D1 Integration

## Test Philosophy
- Opaque-box, requirement-driven end-to-end testing based on ORIGINAL_REQUEST.md and PROJECT.md.
- Testing methodology: Category-Partition + Boundary Value Analysis (BVA) + Pairwise Combinatorial Testing + Real-World Workload Testing across Tiers 1–4.

## Feature Inventory & Test Coverage Goals
| # | Feature | Source | Tier 1 (Feature) | Tier 2 (Boundary) | Tier 3 (Cross-Feature) | Tier 4 (Real-World) |
|---|---------|--------|:----------------:|:-----------------:|:---------------------:|:-------------------:|
| 1 | Cron Worker Event Promoter & Persistence | ORIGINAL_REQUEST R1 | 6 | 7 | ✓ | ✓ |
| 2 | Pages Functions API Decoupling & D1 Priority | ORIGINAL_REQUEST R2 | 10 | 6 | ✓ | ✓ |
| 3 | Frontend Hardcode Cleanup, Build & Deploy | ORIGINAL_REQUEST R3 | 3 | 4 | ✓ | ✓ |
| 4 | Full Pipeline E2E Integration | ORIGINAL_REQUEST Acceptance Criteria | 2 | 3 | ✓ | 5 |
| **Total** | | | **21** | **20** | **5** | **5** |

---

## Test Architecture & Framework
- **Test Harness**: Vitest runner executing automated test suites against isolated SQLite / miniflare D1 database instances and Node HTTP fetch handlers.
- **Location**: `tests/e2e/`
  - `tests/e2e/tier1-features.test.js`: Tier 1 Feature Coverage tests
  - `tests/e2e/tier2-boundaries.test.js`: Tier 2 Boundary & Corner Case tests
  - `tests/e2e/tier3-combinations.test.js`: Tier 3 Cross-Feature & Decoupling tests
  - `tests/e2e/tier4-scenarios.test.js`: Tier 4 Real-World Application E2E scenarios
- **Invocation Command**: `npm run test:e2e` or `npx vitest run tests/e2e/`

---

## Detailed Test Case Specifications

### Tier 1: Feature Coverage (21 Test Cases)
- `TC-R1-T1-01`: High relevance score news (`relevanceScore >= 80`) promoted to `auto_events`, `events`, and `calendar_events`.
- `TC-R1-T1-02`: High importance keyword news (`并购/重组/政策/美联储决议`) promoted to `events` table.
- `TC-R1-T1-03`: Calendar keyword news (`FOMC/PCE/CPI/非农`) promoted to `calendar_events` table.
- `TC-R1-T1-04`: Normal relevance news (`30 <= score < 80`) saved to `auto_events` without promotion.
- `TC-R1-T1-05`: Low relevance news (`score < 30`) dropped during filter.
- `TC-R1-T1-06`: Cron execution generates execution log entry in `cron_logs` table.
- `TC-R2-T1-01`: `/api/events` returns fallback static seed data when D1 is unbound.
- `TC-R2-T1-02`: `/api/events` reads dynamic data from D1 when D1 `events` table contains rows.
- `TC-R2-T1-03`: `rowToEvent` maps D1 snake_case columns (`transmission_logic`, `related_stocks`, `source_level`, `link_verified`, `benefited_sectors`) to camelCase props.
- `TC-R2-T1-04`: `events.ts` auto-seeds D1 database independently for `events` and `calendar_events` when empty.
- `TC-R2-T1-05`: `/api/events` `POST`/`PUT`/`DELETE` handlers reject unauthorized requests with HTTP 401.
- `TC-R2-T1-06`: `/api/events` `POST` handler inserts new `EventItem` into D1 and returns created item.
- `TC-R2-T1-07`: `/api/dashboard?type=earnings` maps D1 columns (`company_name`, `report_date`, `eps_estimate`) to camelCase props (`company`, `earningsDate`, `epsEstimate`).
- `TC-R2-T1-08`: `/api/dashboard?type=auto-news` filters items by `relevance_score >= ?` and formats `publishedAt`, `sourceUrl`, and `keywords` array.
- `TC-R2-T1-09`: `/api/dashboard?type=futures` structures flat rows into `{ contracts, trendData }`.
- `TC-R2-T1-10`: `/api/dashboard?type=macro` parses JSON string fields for FedWatch and PCE indicators.
- `TC-R3-T1-01`: Vite build (`npm run build`) executes cleanly with exit code 0 and populates `./dist`.
- `TC-R3-T1-02`: `wrangler.jsonc` specifies `pages_build_output_dir: "./dist"` and `stockscope-db` binding.
- `TC-R3-T1-03`: Component files in `src/components/events/` use dynamic props without relying on static fallbacks.
- `TC-R4-T1-01`: End-to-End data pipeline (`cron-worker` -> D1 -> Pages API -> UI output) passes with dynamic data.
- `TC-R4-T1-02`: Deployment bundle `./dist` contains complete single-page app build assets.

### Tier 2: Boundary & Corner Cases (20 Test Cases)
- `TC-R1-T2-01`: Boundary score check (`score = 80` vs `score = 79`).
- `TC-R1-T2-02`: Jaccard similarity deduplication boundary (> 0.6 filtered out, <= 0.6 retained).
- `TC-R1-T2-03`: Undefined news content and missing source URL fallback handling.
- `TC-R1-T2-04`: Invalid publication date string parsing resilience.
- `TC-R1-T2-05`: D1 chunking threshold (> 50 items batch insert statement splitting).
- `TC-R1-T2-06`: SQL parameter escaping against injection characters in news title.
- `TC-R1-T2-07`: Empty news array ingestion handling.
- `TC-R2-T2-01`: Unbound DB fallback for `/api/dashboard` returning valid HTTP 200 responses.
- `TC-R2-T2-02`: Independent table auto-seeding check (empty `calendar_events` seeds even if `events` table has records).
- `TC-R2-T2-03`: `requireAuth` middleware token extraction from `Cookie: auth_token` and `Authorization: Bearer`.
- `TC-R2-T2-04`: `/api/dashboard` invalid `type` query parameter returning HTTP 400 error response.
- `TC-R2-T2-05`: Empty `auto_events` table returning empty array `{ success: true, data: [] }`.
- `TC-R2-T2-06`: Large payload handling for `/api/events` `POST` with 100+ sector tags.
- `TC-R3-T2-01`: Vite build warnings audit ensuring no unresolved import or syntax errors.
- `TC-R3-T2-02`: Verification that zero residual static `defaultData` arrays are rendered in UI components when API returns empty dataset.
- `TC-R3-T2-03`: Verification of `d1_databases` ID and database name consistency in `wrangler.jsonc`.
- `TC-R3-T2-04`: Verification that `functions/` directory handlers export valid `onRequest` methods.
- `TC-R4-T2-01`: Concurrent ingestion and API reading race condition safety.
- `TC-R4-T2-02`: Network error resilience during news source polling.
- `TC-R4-T2-03`: D1 transaction rollback safety on batch insert failure.

### Tier 3: Cross-Feature Combinations (5 Test Cases)
- `TC-R-T3-01`: Ingestion -> D1 Persistence -> Pages API Output pipeline.
- `TC-R-T3-02`: Pages API Output -> Frontend React Component rendering flow.
- `TC-R-T3-03`: End-to-End dynamic data flow with zero static array dependency.
- `TC-R-T3-04`: Decoupled auto-seeding & D1 overwrite verification.
- `TC-R-T3-05`: Vite build distribution & Wrangler Pages deployment asset bundle validation.

### Tier 4: Real-World Applications (5 Test Cases)
- `TC-R-T4-01`: FOMC Interest Rate Decision event ingestion, D1 persistence, `/api/events` response, and `FedWatchProbabilityPanel` rendering.
- `TC-R-T4-02`: Semiconductor M&A news event ingestion, promotion, and `SectorTransmissionMatrix` sector impact rendering.
- `TC-R-T4-03`: US Macro PCE Inflation report update, D1 persistence, `/api/dashboard?type=macro`, and `PceTrackerPanel` rendering.
- `TC-R-T4-04`: Big Tech quarterly earnings release ingestion, D1 `earnings_tracker` persistence, `/api/dashboard?type=earnings`, and `EarningsTracker` table rendering.
- `TC-R-T4-05`: Full StockScope deployment verification: clean Vite build, complete D1 API dynamic output, and Wrangler Cloudflare Pages deployment readiness.

---

## Coverage & Success Thresholds
- **Tier 1 Pass Rate**: 100% (21/21)
- **Tier 2 Pass Rate**: 100% (20/20)
- **Tier 3 Pass Rate**: 100% (5/5)
- **Tier 4 Pass Rate**: 100% (5/5)
- **Overall Requirement**: All 51 test cases must pass with 0 failures prior to publishing `TEST_READY.md`.
