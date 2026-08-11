# Requirement R3 Frontend & Deployment Technical Analysis Report

**Investigator**: explorer_3 (teamwork_preview_explorer)  
**Target Project**: `e:\aicode\qoder\finance`  
**Date**: 2026-08-07  

---

## 1. Executive Summary

Requirement R3 focuses on inspecting frontend components to eliminate static hardcoded fallbacks, verifying the Vite build pipeline, and confirming the Cloudflare Pages deployment configuration (`wrangler.jsonc` / `wrangler pages deploy`).

Key conclusions from this investigation:
1. **Frontend Architecture**: All major views (`Events.jsx`, `LiveFlashFeed.jsx`, `KrxForeignFlowTracker.jsx`, `EarningsTracker.jsx`, `FuturesPositioning.jsx`, `MacroIndicators.jsx`, `AutoNewsFeed.jsx`) pull dynamic data from Pages Functions (`/api/events`, `/api/flash-news`, `/api/krx-flow`, `/api/dashboard`).
2. **Residual Hardcoded Static Fallback Data**: Four components (`FedWatchProbabilityPanel.jsx`, `PceTrackerPanel.jsx`, `ImpactRadarChart.jsx`, `SectorTransmissionMatrix.jsx`) contain local static fallback objects/arrays used when prop data is null.
3. **Vite Build Setup**: Configured via `vite.config.js` with React plugin, `@` alias, output directory `./dist`, and API proxy to `http://localhost:8788`.
4. **Cloudflare Pages Configuration**: `wrangler.jsonc` is properly set up with `pages_build_output_dir: "./dist"`, `d1_databases` binding `DB` (database ID `f6a370fc-f012-4d97-8245-415f895c80f3`), and `JWT_SECRET`.

---

## 2. Frontend Component Architecture & Data Flow

### 2.1 Core Page & Component Mapping

| Component | Path | Data Source / Endpoint | Data Fetching Mechanism |
| shadow | --- | --- | --- |
| `Events` | `src/pages/Events.jsx` | `/api/events` | `fetchMarketEvents()` via `fetchWithRetry()` |
| `LiveFlashFeed` | `src/components/events/LiveFlashFeed.jsx` | `/api/flash-news` | `fetch('/api/flash-news')` + 60s auto-polling |
| `KrxForeignFlowTracker` | `src/components/events/KrxForeignFlowTracker.jsx` | `/api/krx-flow` | `fetchWithRetry('/api/krx-flow')` |
| `EventTickerBanner` | `src/components/events/EventTickerBanner.jsx` | `/api/events` & `/api/flash-news` | Parallel `Promise.all` fetching + 90s auto-refresh |
| `EarningsTracker` | `src/components/dashboard/EarningsTracker.jsx` | `/api/dashboard?type=earnings` | `fetchDashboardData('earnings')` |
| `FuturesPositioning` | `src/components/dashboard/FuturesPositioning.jsx` | `/api/dashboard?type=futures` | `fetchDashboardData('futures')` |
| `MacroIndicators` | `src/components/dashboard/MacroIndicators.jsx` | `/api/dashboard?type=macro` | `fetchDashboardData('macro')` |
| `AutoNewsFeed` | `src/components/dashboard/AutoNewsFeed.jsx` | `/api/dashboard?type=auto-news` | `fetchDashboardData('auto-news')` |

### 2.2 API Layer (`src/services/api.js`)
- `fetchWithRetry(url)`: First attempts HTTP fetch to `/api/*` (Cloudflare Pages Function). If non-OK/502/intercepted in browser, gracefully falls back to direct EastMoney JSONP requests (`getDirectEastmoneyUrl()`) or cached data (`dataCache`).
- CRUD helper functions `addEvent()`, `updateEvent()`, `deleteEvent()` send POST/PUT/DELETE requests to `/api/events`.

---

## 3. Residual Hardcoded Static Fallback Data & Mock Fixtures

During static code inspection of `src/`, the following residual hardcoded arrays and static mock structures were identified:

### 3.1 Component Hardcoded Fallbacks

1. **`src/components/events/FedWatchProbabilityPanel.jsx` (Lines 5–11)**
   ```javascript
   const defaultData = {
     meetingDate: '2026-09-17',
     cut25bp: 78.5,
     cut50bp: 11.5,
     holdRate: 10.0,
     comment: 'CME 利率期货显示，市场押注 9 月美联储开启降息的概率高达 90%，降息 25 个基点为绝对主流。'
   };
   const data = fedWatchData || defaultData;
   ```
   - **Impact**: If `fedWatchData` from `/api/events` or `/api/dashboard` is undefined or missing, the component displays static hardcoded probabilities (78.5%, 11.5%, 10.0%) and meeting date `2026-09-17`.

2. **`src/components/events/PceTrackerPanel.jsx` (Lines 6–19)**
   ```javascript
   const defaultPce = [
     { month: '25-07', corePceYoY: 2.9, target: 2.0 },
     { month: '25-08', corePceYoY: 2.8, target: 2.0 },
     ...
     { month: '26-06', corePceYoY: 2.6, target: 2.0 },
   ];
   const data = pceData && pceData.length > 0 ? pceData : defaultPce;
   ```
   - **Impact**: If `pceData` array is empty or undefined, chart falls back to 12 hardcoded historical months (`25-07` through `26-06`).

3. **`src/components/events/ImpactRadarChart.jsx` (Lines 7–14 & Lines 77–90)**
   ```javascript
   const defaultScores = {
     usTech: 85, chinaEquities: 75, semisAI: 92,
     bondsRates: 80, emergingMkts: 78, sentiment: 86
   };
   ```
   - **Impact**: Hardcoded 6-axis radar scores fallback (`defaultScores`), plus static footer text card labels (e.g. `半导体/AI (98)`, `美债利好 (95)`, `新兴回流`).

4. **`src/components/events/SectorTransmissionMatrix.jsx` (Lines 5–7)**
   ```javascript
   const defaultBenefited = ['AI光模块 / CPO', 'GPU晶圆代工', '存储芯片 (HBM3e)', '高估值科技/创业板'];
   ```
   - **Impact**: Static array fallback when `benefitedSectors` prop is omitted or empty.

### 3.2 Mock Files Status
- **`src/services/mock.js`**: `MOCK_INDICES_DATA = null; MOCK_KLINE_DATA = () => ({ data: { klines: [] } });` — Already cleared.
- **`src/data/industryChains.js`**: Contains static graph relationship definitions for individual stock industry chains (`002459`, `600519`, `300750`).

---

## 4. Build Setup & Dependency Analysis

### 4.1 `package.json`
- **Build Script**: `"build": "vite build"`
- **Dependencies**:
  - `react`: `^18.3.1`, `react-dom`: `^18.3.1`, `react-router-dom`: `^6.28.2`
  - `recharts`: `^2.15.1` (used for PCE AreaChart, CapEx BarChart, Krx BarChart, RadarChart, Futures BarChart)
  - `lucide-react`: `^0.475.0`
  - `klinecharts`: `^9.8.11`, `jose`: `^5.9.6`
- **DevDependencies**: `@vitejs/plugin-react` `^4.3.4`, `vite` `^6.1.0`, `tailwindcss` `^3.4.17`

### 4.2 `vite.config.js`
```javascript
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    proxy: {
      '/api': {
        target: 'http://localhost:8788',
        changeOrigin: true,
      },
    },
  },
});
```

### 4.3 `tsconfig` Status
- Project root uses standard JavaScript/JSX (`main.jsx`, `App.jsx`, `Events.jsx`, etc.).
- `cron-worker/tsconfig.json` handles TypeScript compilation for the Cloudflare Worker module.

---

## 5. Cloudflare Pages & Wrangler Deployment Setup

### 5.1 Configuration File: `wrangler.jsonc`
```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "stockscope",
  "pages_build_output_dir": "./dist",
  "compatibility_date": "2026-07-21",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "stockscope-db",
      "database_id": "f6a370fc-f012-4d97-8245-415f895c80f3"
    }
  ],
  "vars": {
    "JWT_SECRET": "stockscope-jwt-secret-key-2026"
  }
}
```

### 5.2 Deployment Workflow for Pages
1. Build static output: `npm run build` (outputs to `./dist`).
2. Deploy to Cloudflare Pages: `npx wrangler pages deploy ./dist --project-name=stockscope`
3. Function integration: Cloudflare automatically mounts `functions/api/*.ts` as Pages Functions API endpoints bound to D1 database `stockscope-db`.

---

## 6. Recommendations for Implementer

1. **Remove / Refactor Fallback Fixtures**:
   - In `FedWatchProbabilityPanel.jsx` & `PceTrackerPanel.jsx`: Render skeleton/empty state instead of static `defaultData`/`defaultPce` when API returns null or empty.
   - In `ImpactRadarChart.jsx` & `SectorTransmissionMatrix.jsx`: Derive radar scores and benefited sectors dynamically from `selectedEvent` or D1 payload.
2. **Build Verification**:
   - Ensure `npm run build` completes cleanly into `./dist`.
3. **Deployment Verification**:
   - Execute `npx wrangler pages deploy ./dist --project-name=stockscope` and test live `/api/events` and `/api/dashboard` endpoints against D1.
