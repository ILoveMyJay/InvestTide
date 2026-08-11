# Scope: Milestone R3 — Frontend Cleanup, Vite Build & Cloudflare Pages Deployment

## Architecture
- **Frontend SPA**: React + Vite application.
- **Pages Functions**: Serverless functions under `functions/api/` serving D1 data.
- **Deployment**: Cloudflare Pages (`stockscope`) deploying `./dist` with D1 binding `DB` -> `stockscope-db`.

## Feature Inventory
| # | Feature | Description | Milestone | Source |
|---|---------|-------------|-----------|--------|
| 3 | Frontend Hardcode Cleanup, Build & Pages Deploy | Clean residual static defaults in FedWatch, PCE, ImpactRadar, SectorMatrix; run npm run build; deploy to Cloudflare Pages via wrangler | M3 | ORIGINAL_REQUEST R3 |

## Milestones
| # | Name | Scope | Dependencies | Status |
|---|------|-------|-------------|--------|
| 3 | Milestone R3 | Frontend fallback cleanup, Vite production build, Cloudflare Pages deploy, online endpoint verification | M1, M2 | IN_PROGRESS |

## Interface Contracts
- `FedWatchProbabilityPanel.jsx` receives `fedWatchData` prop from `/api/events` or `/api/dashboard?type=macro`. Fallback defaults removed; empty/loading UI shown if data absent.
- `PceTrackerPanel.jsx` receives `pceData` prop from `/api/events` or `/api/dashboard?type=macro`. Fallback defaults removed.
- `ImpactRadarChart.jsx` receives radar score props or dynamically computes them from event impact data. Fallback `defaultScores` removed.
- `SectorTransmissionMatrix.jsx` receives `benefitedSectors` array dynamically derived from event data. Fallback `defaultBenefited` removed.
- `/api/events` returns JSON with dynamic D1 content.

## Code Layout
- `src/components/events/FedWatchProbabilityPanel.jsx`
- `src/components/events/PceTrackerPanel.jsx`
- `src/components/events/ImpactRadarChart.jsx`
- `src/components/events/SectorTransmissionMatrix.jsx`
