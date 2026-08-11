# Scope: E2E Automated Test Suite (M_E2E)

## Architecture
- **Test Runner & Harness**: Vitest runner operating in `tests/e2e/`.
- **Target Modules**:
  - Data Ingestion (`cron-worker/src/promoter.ts`, `cron-worker/src/filter.ts`, `cron-worker/src/index.ts`)
  - Serverless Pages APIs (`functions/api/events.ts`, `functions/api/dashboard.ts`, `functions/api/_middleware.ts`)
  - Frontend SPA & Build (`src/components/events/*`, Vite build, `wrangler.jsonc`)
  - Cloudflare D1 Integration (`events`, `calendar_events`, `auto_events`, `earnings_tracker`, `macro_indicators`, `futures_positioning`, `cron_logs`)

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 1 | Cron Worker Event Promoter & Persistence | Verify high score / keyword event promotion and D1 tables writing | M_E2E_1 | ORIGINAL_REQUEST R1 |
| 2 | Pages Functions API Decoupling & D1 Priority | Verify dynamic D1 database queries, independent auto-seeding, and snake_case to camelCase mappings | M_E2E_2 | ORIGINAL_REQUEST R2 |
| 3 | Frontend Decoupling, Build & Pages Deploy | Verify Vite build, Wrangler Pages config, and static fallback cleanup | M_E2E_3 | ORIGINAL_REQUEST R3 |
| 4 | Full Pipeline E2E Integration | Verify end-to-end ingestion -> D1 -> API -> UI rendering flow and publish TEST_READY.md | M_E2E_4 | ORIGINAL_REQUEST Acceptance Criteria |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 1 | M_E2E_1: Test Infrastructure & Harness Setup | Set up Vitest / test runner infrastructure in `tests/e2e/` | none | IN_PROGRESS |
| 2 | M_E2E_2: Tier 1 & Tier 2 Test Cases Implementation | Implement 21 Tier 1 feature tests and 20 Tier 2 boundary tests | M_E2E_1 | PLANNED |
| 3 | M_E2E_3: Tier 3 & Tier 4 Test Cases Implementation | Implement 5 Tier 3 cross-feature tests and 5 Tier 4 real-world application scenarios | M_E2E_2 | PLANNED |
| 4 | M_E2E_4: Test Execution, Gate Checks & TEST_READY.md | Execute full test suite, verify pass rates, pass audit gate, and publish TEST_READY.md | M_E2E_3 | PLANNED |

## Interface Contracts
- Test runner invocation: `npx vitest run tests/e2e/`
- Output signal: `TEST_READY.md` published at project root `e:\aicode\qoder\finance\TEST_READY.md`.

## Code Layout
- `tests/e2e/harness.js`: Isolated SQLite D1 mock and fetch request test helper
- `tests/e2e/tier1-features.test.js`: Tier 1 test scripts
- `tests/e2e/tier2-boundaries.test.js`: Tier 2 test scripts
- `tests/e2e/tier3-combinations.test.js`: Tier 3 test scripts
- `tests/e2e/tier4-scenarios.test.js`: Tier 4 test scripts
