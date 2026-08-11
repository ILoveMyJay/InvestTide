# Project Implementation Plan: StockScope Dynamic Data & Cloudflare D1 Integration

## Overview
Transform StockScope financial dashboard from hardcoded static fallback arrays to dynamic data fetched from Cloudflare D1 database and real-time APIs. Upgrade `cron-worker` with Event Promoter logic to auto-promoted and persist high-relevance financial news/events into D1 tables. Decouple Pages Functions and frontend components, build Vite production bundle, and deploy to Cloudflare Pages via wrangler.

## Key Requirements & Milestones
1. **R1: Cron Worker Event Promoter & D1 Persistence**
   - Upgrade `cron-worker` to poll financial data sources (Wallstreetcn, Eastmoney, CNBC, FRED, etc.).
   - Implement Event Promoter filter (`relevanceScore >= 80` or keywords: 并购/重组/政策/美联储决议).
   - Construct structured `EventItem` and write into D1 `events` and `calendar_events` tables.
2. **R2: Pages Functions Decoupling & D1 Database Priority**
   - Refactor `functions/api/events.ts` and `functions/api/dashboard.ts`.
   - Remove hard dependencies on static `SEED_EVENTS` / `SEED_CALENDAR` arrays.
   - Return dynamic data from D1 database when records exist.
3. **R3: Frontend Hardcode Cleanup, Build & Cloudflare Pages Deployment**
   - Inspect and clean frontend components (`/events` timeline, 7x24 news, calendar, etc.) from residual hardcoded static fallbacks.
   - Run `npm run build` to verify clean Vite build without TS/JSX errors.
   - Deploy to Cloudflare Pages via `npx wrangler pages deploy ./dist --project-name=stockscope`.
   - Verify live deployed online API outputs.
4. **E2E Testing Track**
   - Develop automated test suite covering end-to-end data pipeline: scraper -> D1 -> Pages API -> Frontend.

## Phased Workflow
- **Phase 0: Codebase & Specification Survey** (3 Parallel Explorers)
  - Explorer 1: `cron-worker` structure, D1 schema/migrations, data sources, Event Promoter logic.
  - Explorer 2: `functions/api/` APIs, D1 bindings, static seed arrays, data models.
  - Explorer 3: Frontend components in `src/`, static hardcoded fallback usages, Vite build script, Wrangler Pages deployment setup.
- **Phase 1: Architecture & Decomposition (`PROJECT.md`)**
  - Merge Explorer findings into `PROJECT.md`.
  - Define feature inventory, milestone boundaries, interface contracts, and E2E test plan.
- **Phase 2: Milestone Execution (Dual Track)**
  - E2E Testing Orchestration (Test Suite creation & publish `TEST_READY.md`).
  - Implementation Sub-orchestrators for R1, R2, R3.
  - Iteration loops: Explorer -> Worker -> Reviewer -> Challenger -> teamwork_preview_auditor.
- **Phase 3: Final Verification & Deployment**
  - Verify 100% E2E test passing and clean forensic audit.
  - Deploy to Cloudflare Pages and verify live online API endpoints.
