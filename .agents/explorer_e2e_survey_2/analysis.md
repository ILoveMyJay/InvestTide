# E2E Test Survey & Specifications: Pages Functions APIs & Cloudflare D1 Integration (Requirement R2)

## 1. Executive Summary & Scope

This analysis investigates the Cloudflare Pages Functions API endpoints (`functions/api/events.ts`, `functions/api/dashboard.ts`, `functions/api/_middleware.ts`, `functions/api/flash-news.ts`) and Cloudflare D1 database integration (`schema.sql`) for **Requirement R2**:
> **R2. Pages Functions 接口解耦与 D1 数据库优先**  
> 重构 `functions/api/events.ts` 与 `functions/api/dashboard.ts`，解除对静态 `SEED_EVENTS` / `SEED_CALENDAR` 等数组的硬依赖。当 D1 数据库存在记录时，优先全量返回 D1 中的动态数据。

### Core Survey Objectives
1. **Endpoint & Database Analysis**: Detailed inspection of Pages Functions query logic, fallback mechanisms, field name transformations (snake_case to camelCase), and response payloads.
2. **Testability & Runner Analysis**: Evaluation of execution strategies for testing Cloudflare Pages Functions (direct export invocation with mock D1 vs `wrangler pages dev` / Miniflare HTTP runner).
3. **Tiered Test Specification Design**: Comprehensive formulation of Tier 1 (Unit/Handler), Tier 2 (HTTP API Integration), and Tier 3 (End-to-End Pipeline) test specifications.

---

## 2. Codebase & Endpoint Architecture Analysis

### 2.1 `functions/api/events.ts` Analysis

#### Handlers Supported
- `onRequest`: Entry point handling `GET`, `POST`, `PUT`, `DELETE`.

#### Data Flow & D1 Query Logic
1. **Fallback Check**: `if (!DB)` returns static `SEED_EVENTS` and `SEED_CALENDAR`.
2. **Dynamic Queries**:
   - `SELECT * FROM events ORDER BY date DESC, time DESC`
   - `SELECT * FROM calendar_events ORDER BY date ASC, time ASC`
3. **Auto-Seeding Logic Flaw**:
   ```typescript
   if ((!eventRows || eventRows.length === 0) && (!calendarRows || calendarRows.length === 0)) {
     await seedEvents(DB);
     await seedCalendar(DB);
     ...
   }
   ```
   *Critical Finding*: Seeding is coupled with an `AND` condition. If `events` has data (e.g. written by `cron-worker` Event Promoter), but `calendar_events` is empty, `seedCalendar` is **never executed**, resulting in an empty `calendar: []` response.
4. **Field Mapping (snake_case -> camelCase)**:
   - D1 `events` table columns: `id`, `title`, `time`, `date`, `category`, `impact`, `score`, `summary`, `transmission_logic`, `related_stocks`, `source`, `source_level`, `source_url`, `link_verified`, `benefited_sectors`.
   - `rowToEvent` transformation mapping:
     - `transmissionLogic: row.transmission_logic`
     - `relatedStocks: parseJsonField(row.related_stocks)` (JSON string parsed to `string[]`)
     - `sourceLevel: row.source_level ?? undefined`
     - `sourceUrl: row.source_url ?? undefined`
     - `linkVerified: row.link_verified ?? 0`
     - `benefitedSectors: parseJsonField(row.benefited_sectors)` (JSON string parsed to `string[]`)
5. **Response Structure**:
   ```json
   {
     "success": true,
     "updatedAt": "2026-08-07T05:20:00.000Z",
     "liveStatus": "ONLINE_7X24",
     "events": [ ...EventItem ],
     "annualCapExData": [ ...AnnualCapExItem ],
     "pceData": [ ...PceDataPoint ],
     "fedWatchData": { ...FedWatchData },
     "calendar": [ ...CalendarItem ]
   }
   ```
6. **Authentication & Authorization**:
   - `requireAuth(context)` checks `context.data?.userId`. Returns 401 JSON error response if unauthenticated for `POST`, `PUT`, `DELETE`. `GET` requests remain public.

---

### 2.2 `functions/api/dashboard.ts` Analysis

#### Handlers Supported
- `onRequestGet`: Handles `GET /api/dashboard?type=<type>`.

#### Query Parameters & Database Tables
| `type` Parameter | Target D1 Table | D1 Query | Field Transformation Requirement |
|---|---|---|---|
| `earnings` | `earnings_tracker` | `SELECT * FROM earnings_tracker WHERE status IN ('upcoming', 'reported') ORDER BY report_date ASC` | Map D1 snake_case (`company_name`, `report_date`, `eps_estimate`, `eps_actual`, `revenue_estimate`, `revenue_actual`) to frontend expected properties (`company`, `earningsDate`, `epsEstimate`, `epsActual`, `revenueEstimate`, `revenueActual`). |
| `futures` | `futures_positioning` | `SELECT * FROM futures_positioning ORDER BY trade_date DESC LIMIT 35` | Aggregate flat database rows into `{ contracts: [...], trendData: [...] }` or output structured JSON matching `FuturesPositioning.jsx`. |
| `macro` | `macro_indicators` | `SELECT * FROM macro_indicators WHERE id IN (SELECT MAX(id) FROM macro_indicators GROUP BY indicator_type) ORDER BY id DESC` | Parse `data_json` string for each `indicator_type` and aggregate into `{ fedWatch, pce, cpi, unemployment }`. |
| `auto-news` | `auto_events` | `SELECT * FROM auto_events WHERE relevance_score >= ? ORDER BY relevance_score DESC, published_at DESC LIMIT 50` | Map `relevance_score` to `score`, `published_at` to `publishedAt`, `source_url` to `sourceUrl`, `source` to `sourceCode`, and parse `keywords` JSON string. |
| `cron-logs` | `cron_logs` | `SELECT * FROM cron_logs ORDER BY run_at DESC LIMIT 10` | Return latest cron logs with `runAt`, `sourcesFetched`, `eventsAdded`, `eventsFiltered`, `durationMs`. |

---

### 2.3 `functions/api/_middleware.ts` Analysis

- Intercepts requests to Cloudflare Pages Functions.
- Public paths (`/api/login`, `/api/logout`, `/api/health`, `/api/search`, `/api/events` GET, `/api/dashboard` GET) skip strict authentication blocking.
- Verifies JWT token from `Cookie: auth_token=...` or `Authorization: Bearer <token>` using secret `JWT_SECRET`.
- On successful verification, injects `context.data.userId` and `context.data.username`.
- For protected routes (`POST/PUT/DELETE /api/events`, `/api/watchlist`, `/api/settings`), returns HTTP 401 if token is invalid or missing.

---

### 2.4 D1 Database Schema Summary (`schema.sql`)

```sql
-- events table
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, time TEXT NOT NULL, date TEXT NOT NULL,
  category TEXT NOT NULL, impact TEXT NOT NULL, score INTEGER NOT NULL, summary TEXT NOT NULL,
  transmission_logic TEXT NOT NULL, related_stocks TEXT DEFAULT '[]', source TEXT,
  source_level TEXT, source_url TEXT, link_verified INTEGER DEFAULT 0,
  benefited_sectors TEXT DEFAULT '[]', created_at TEXT DEFAULT (datetime('now')), updated_at TEXT DEFAULT (datetime('now'))
);

-- calendar_events table
CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY, date TEXT NOT NULL, time TEXT NOT NULL, event TEXT NOT NULL,
  country TEXT NOT NULL, importance TEXT DEFAULT 'high', forecast TEXT, previous TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- auto_events table
CREATE TABLE IF NOT EXISTS auto_events (
  id TEXT PRIMARY KEY, title TEXT NOT NULL, content TEXT, source TEXT NOT NULL,
  source_url TEXT, published_at TEXT NOT NULL, category TEXT DEFAULT 'general',
  relevance_score INTEGER DEFAULT 0, keywords TEXT DEFAULT '[]', impact TEXT DEFAULT 'neutral',
  is_promoted INTEGER DEFAULT 0, created_at TEXT DEFAULT (datetime('now'))
);
```

---

## 3. Testability & Runner Architecture Analysis

To test Pages Functions endpoints end-to-end and in unit/integration environments, three strategies are established:

### Strategy 1: Direct Handler Invocation (Vitest / Node.js Test Harness)
- **Concept**: Import `onRequest` from `functions/api/events.ts` and `onRequestGet` from `functions/api/dashboard.ts`. Pass a mock `context` object containing `request` (standard `Request` object) and `env.DB` (mock object simulating D1 prepared statements and execution methods).
- **Mock D1 Implementation**:
  - Emulate `prepare(sql)`, `bind(...args)`, `all()`, `run()`, `batch()`.
  - Can wrap in-memory SQLite (e.g. `better-sqlite3` or JavaScript SQLite engine) to test real SQL queries.
- **Benefits**: High speed, zero network overhead, deterministic state reset between test cases. Perfect for Tier 1 testing.

### Strategy 2: Local HTTP Integration (Miniflare / `wrangler pages dev`)
- **Concept**: Launch local `wrangler pages dev --d1 DB=stockscope-db` on a local port (e.g. 8788). Issue HTTP requests using standard `fetch()`.
- **Database Seeding**: Execute `npx wrangler d1 execute stockscope-db --local --command="..."` to populate D1 with test fixtures before HTTP request execution.
- **Benefits**: Tests real Cloudflare Pages Functions runtime environment, `_middleware.ts` CORS, JWT cookie/header parsing, and HTTP status codes. Perfect for Tier 2 testing.

### Strategy 3: Full Ingestion-to-Frontend E2E Pipeline
- **Concept**: Validate that records inserted into D1 by `cron-worker` (or promoter service) immediately flow through `/api/events` and `/api/dashboard?type=auto-news` with correct field mappings, and are correctly rendered by React frontend components without hardcoded fallback overrides.
- **Benefits**: Verifies full system requirement R2 acceptance criteria. Perfect for Tier 3 testing.

---

## 4. Requirement R2 Tiered Test Case Specifications

### 4.1 Tier 1: Unit & Handler-Level Test Specifications

#### TC-R2-T1-01: Unbound D1 Fallback Behavior (`GET /api/events`)
- **Objective**: Verify that when `env.DB` is `undefined`, the endpoint gracefully returns static seed data with 200 OK.
- **Preconditions**: `context.env.DB = undefined`, HTTP GET `/api/events`.
- **Test Steps**: Call `onRequest(context)`.
- **Expected Outcome**:
  - Status code: `200`.
  - Body `success`: `true`.
  - Body `events`: Array matching `SEED_EVENTS`.
  - Body `calendar`: Array matching `SEED_CALENDAR`.
  - Headers include `Content-Type: application/json; charset=utf-8`.

#### TC-R2-T1-02: D1 Dynamic Priority & Field Mapping (`GET /api/events`)
- **Objective**: Verify that when D1 contains records, D1 dynamic data takes priority over seed arrays and fields are mapped from snake_case to camelCase.
- **Preconditions**: D1 `events` table populated with custom dynamic record:
  - `id: 'evt-test-99'`
  - `transmission_logic: 'Direct impact on AI chip makers'`
  - `related_stocks: '["NVDA", "TSM"]'`
  - `benefited_sectors: '["AI Chips", "Foundry"]'`
  - `link_verified: 1`
- **Test Steps**: Call `onRequest(context)`.
- **Expected Outcome**:
  - Status code: `200`.
  - First event item contains `transmissionLogic === 'Direct impact on AI chip makers'`.
  - `relatedStocks` is an Array `['NVDA', 'TSM']`.
  - `benefitedSectors` is an Array `['AI Chips', 'Foundry']`.
  - `linkVerified === 1`.
  - Field names in response must NOT contain raw snake_case keys (`transmission_logic`, `related_stocks`).

#### TC-R2-T1-03: Independent Auto-Seeding Decoupling (`GET /api/events`)
- **Objective**: Verify that `events` and `calendar_events` auto-seeding logic operates independently when one table is empty.
- **Preconditions**:
  - Scenario A: D1 `events` table has 1 record, D1 `calendar_events` table has 0 records.
  - Scenario B: D1 `calendar_events` table has 1 record, D1 `events` table has 0 records.
- **Test Steps**: Call `onRequest(context)` for Scenario A and Scenario B.
- **Expected Outcome**:
  - In Scenario A: `events` returns existing D1 record; `calendar` is auto-seeded from `SEED_CALENDAR` and returned non-empty.
  - In Scenario B: `calendar` returns existing D1 record; `events` is auto-seeded from `SEED_EVENTS` and returned non-empty.

#### TC-R2-T1-04: Authorization Enforcement on Mutating Endpoints (`POST/PUT/DELETE /api/events`)
- **Objective**: Verify that `POST`, `PUT`, `DELETE` operations require valid authentication.
- **Preconditions**: `context.data.userId = undefined`.
- **Test Steps**:
  - Send `POST /api/events` with sample body.
  - Send `PUT /api/events?id=evt-001` with sample body.
  - Send `DELETE /api/events?id=evt-001`.
- **Expected Outcome**:
  - Response status: `401 Unauthorized` for all three requests.
  - Body contains `{ error: '未登录，请先登录管理员账号' }`.

#### TC-R2-T1-05: Dynamic Event Creation & Insertion (`POST /api/events`)
- **Objective**: Verify authorized event creation writes snake_case columns into D1.
- **Preconditions**: `context.data.userId = 1`, `context.env.DB` active.
- **Test Steps**: Send `POST /api/events` with body:
  ```json
  {
    "title": "Fed rate cut announcement",
    "time": "2026-09-17 02:00",
    "date": "2026-09-17",
    "category": "fomc",
    "impact": "positive",
    "score": 5,
    "summary": "50bps rate cut announced",
    "transmissionLogic": "Lowers borrowing costs",
    "relatedStocks": ["QQQ", "SPY"],
    "benefitedSectors": ["Tech", "Real Estate"]
  }
  ```
- **Expected Outcome**:
  - Response status: `201 Created`.
  - Response body: `{ success: true, id: 'evt-...' }`.
  - D1 `events` table contains new row with `transmission_logic = 'Lowers borrowing costs'` and `related_stocks = '["QQQ","SPY"]'`.

#### TC-R2-T1-06: Dashboard Tech Giants Earnings (`GET /api/dashboard?type=earnings`)
- **Objective**: Verify `earnings_tracker` query and camelCase field mapping.
- **Preconditions**: D1 `earnings_tracker` contains row:
  - `symbol: 'NVDA'`, `company_name: 'NVIDIA Corp'`, `report_date: '2026-08-27'`, `eps_estimate: 0.65`, `eps_actual: 0.68`, `revenue_estimate: 30000`, `revenue_actual: 31200`, `status: 'reported'`.
- **Test Steps**: Call `onRequestGet(context)` with `type=earnings`.
- **Expected Outcome**:
  - Status: `200`.
  - Body `data[0]` contains:
    - `company === 'NVIDIA Corp'`
    - `earningsDate === '2026-08-27'`
    - `epsEstimate === 0.65`
    - `epsActual === 0.68`
    - `revenueEstimate === 30000`
    - `revenueActual === 31200`

#### TC-R2-T1-07: Dashboard Auto-News Ingestion Output (`GET /api/dashboard?type=auto-news`)
- **Objective**: Verify `auto_events` query, score filtering (`min_score`), and property mapping.
- **Preconditions**: D1 `auto_events` contains 2 rows:
  - Row 1: `title: 'High Score Event'`, `relevance_score: 85`, `published_at: '2026-08-07 10:00'`, `keywords: '["AI", "Semiconductor"]'`
  - Row 2: `title: 'Low Score Event'`, `relevance_score: 40`, `published_at: '2026-08-07 09:00'`, `keywords: '["General"]'`
- **Test Steps**: Call `onRequestGet(context)` with `type=auto-news&min_score=50`.
- **Expected Outcome**:
  - Status: `200`.
  - Only Row 1 is returned in `data` (Row 2 filtered out).
  - Row 1 mapped fields: `score === 85`, `publishedAt === '2026-08-07 10:00'`, `keywords` is Array `['AI', 'Semiconductor']`.

#### TC-R2-T1-08: Dashboard Citic Futures Position Structuring (`GET /api/dashboard?type=futures`)
- **Objective**: Verify raw `futures_positioning` rows are formatted into structured `{ contracts, trendData }`.
- **Preconditions**: D1 `futures_positioning` populated with records for `IF2609`, `IH2609`, `IC2609`, `IM2609`.
- **Test Steps**: Call `onRequestGet(context)` with `type=futures`.
- **Expected Outcome**:
  - Status: `200`.
  - Body `data` contains `contracts` array and `trendData` array matching component schema requirements.

#### TC-R2-T1-09: Dashboard Macro Indicators Aggregation (`GET /api/dashboard?type=macro`)
- **Objective**: Verify latest macro indicator entries are grouped and parsed from `data_json`.
- **Preconditions**: D1 `macro_indicators` has entries for `fedWatch`, `pce`, `cpi`, `unemployment`.
- **Test Steps**: Call `onRequestGet(context)` with `type=macro`.
- **Expected Outcome**:
  - Status: `200`.
  - Body `data` contains parsed JSON objects for each macro indicator type.

#### TC-R2-T1-10: Dashboard Invalid Type Error Handling (`GET /api/dashboard?type=invalid`)
- **Objective**: Verify 400 Bad Request returned on invalid `type` query parameter.
- **Preconditions**: `type=unknown`.
- **Test Steps**: Call `onRequestGet(context)` with `type=invalid`.
- **Expected Outcome**:
  - Response status: `400`.
  - Body: `{ success: false, error: 'Invalid or missing type parameter...' }`.

---

### 4.2 Tier 2: Local HTTP Integration Test Specifications (Wrangler Pages Dev / Miniflare)

#### TC-R2-T2-01: Full HTTP GET `/api/events` Integration
- **Objective**: Validate HTTP status, headers, and CORS headers under running Wrangler server.
- **Preconditions**: `wrangler pages dev` running locally at `http://127.0.0.1:8788`.
- **Test Steps**: `fetch('http://127.0.0.1:8788/api/events')`.
- **Expected Outcome**:
  - HTTP status `200 OK`.
  - Header `Content-Type: application/json; charset=utf-8`.
  - Header `Cache-Control` present.
  - JSON payload contains `success: true`, `events`, `calendar`, `annualCapExData`, `pceData`, `fedWatchData`.

#### TC-R2-T2-02: HTTP Event CRUD Lifecycle with JWT Cookie Authentication
- **Objective**: Verify full POST -> GET -> PUT -> DELETE lifecycle over HTTP.
- **Preconditions**: Admin JWT token generated.
- **Test Steps**:
  1. POST `/api/events` with `Cookie: auth_token=<JWT>` -> Expect `201` and returned `id`.
  2. GET `/api/events` -> Expect returned event list to contain created event.
  3. PUT `/api/events?id=<id>` with `Cookie: auth_token=<JWT>` and updated summary -> Expect `200`.
  4. DELETE `/api/events?id=<id>` with `Cookie: auth_token=<JWT>` -> Expect `200`.
  5. GET `/api/events` -> Expect deleted event is no longer present.

#### TC-R2-T2-03: HTTP Dashboard Query Parameters & Filtering
- **Objective**: Test HTTP `/api/dashboard` for all valid `type` values (`earnings`, `futures`, `macro`, `auto-news`, `cron-logs`).
- **Preconditions**: D1 local database seeded.
- **Test Steps**: Issue HTTP GET for each type parameter.
- **Expected Outcome**: All return `200 OK` with non-null `data` payload.

#### TC-R2-T2-04: Middleware Guard Integration
- **Objective**: Verify `_middleware.ts` rejects unauthenticated access to `/api/watchlist` and `/api/settings` with `401`.
- **Test Steps**: `fetch('http://127.0.0.1:8788/api/watchlist')` without headers.
- **Expected Outcome**: HTTP status `401 Unauthorized`.

---

### 4.3 Tier 3: End-to-End System & Data Pipeline Specifications

#### TC-R2-T3-01: Ingestion -> D1 -> Pages API -> Frontend Rendering Pipeline
- **Objective**: Verify that high-relevance news promoted by `cron-worker` is persisted into D1 `events` and `auto_events`, immediately returned by `/api/events` and `/api/dashboard?type=auto-news`, and properly rendered by React components (`Events.jsx`, `EventTickerBanner.jsx`, `AutoNewsFeed.jsx`).
- **Pipeline Flow**:
  1. Trigger Ingestion: Seed or run `cron-worker` with a heavy news item (`relevanceScore = 95`, keyword `美联储决议`).
  2. Verify Persistence: D1 `events` table contains `evt-...` and D1 `auto_events` table contains `auto-...`.
  3. Query API: GET `/api/events` returns the item with `score: 5`, `transmissionLogic`, `relatedStocks`. GET `/api/dashboard?type=auto-news` returns item with `score: 95`, `publishedAt`, `sourceUrl`.
  4. Frontend Assertion: React component state receives data without console error or missing key warning.

#### TC-R2-T3-02: Zero Static Dependency Verification
- **Objective**: Verify that when static seed arrays (`SEED_EVENTS`, `SEED_CALENDAR`) are removed or D1 data is updated, the API exclusively reflects D1 state and never falls back to hardcoded data when D1 is available.

---

## 5. Summary Matrix & Implementation Recommendations

| Spec ID | Level | Target | Primary Verification Assertion |
|---|---|---|---|
| `TC-R2-T1-01` | Tier 1 | `GET /api/events` | Status 200, fallback returns seed data when `DB` unbound |
| `TC-R2-T1-02` | Tier 1 | `GET /api/events` | D1 dynamic priority, snake_case -> camelCase mapping (`transmissionLogic`, `relatedStocks`) |
| `TC-R2-T1-03` | Tier 1 | `GET /api/events` | Decoupled independent seeding for `events` vs `calendar_events` |
| `TC-R2-T1-04` | Tier 1 | `POST/PUT/DELETE /api/events` | 401 Unauthorized when unauthenticated |
| `TC-R2-T1-05` | Tier 1 | `POST /api/events` | 201 Created and snake_case D1 table insertion |
| `TC-R2-T1-06` | Tier 1 | `GET /api/dashboard?type=earnings` | Field mapping (`company`, `earningsDate`, `epsEstimate`, `epsActual`) |
| `TC-R2-T1-07` | Tier 1 | `GET /api/dashboard?type=auto-news` | Field mapping (`score`, `publishedAt`, `sourceUrl`) & `min_score` filtering |
| `TC-R2-T1-08` | Tier 1 | `GET /api/dashboard?type=futures` | Row aggregation into `{ contracts, trendData }` |
| `TC-R2-T1-09` | Tier 1 | `GET /api/dashboard?type=macro` | Aggregation and JSON parsing of macro indicators |
| `TC-R2-T1-10` | Tier 1 | `GET /api/dashboard?type=invalid` | 400 Bad Request |
| `TC-R2-T2-01` | Tier 2 | HTTP `GET /api/events` | HTTP 200, headers, CORS, body payload over local server |
| `TC-R2-T2-02` | Tier 2 | HTTP CRUD `/api/events` | Full POST -> GET -> PUT -> DELETE HTTP lifecycle with JWT auth |
| `TC-R2-T2-03` | Tier 2 | HTTP `GET /api/dashboard` | All valid `type` query parameters return HTTP 200 |
| `TC-R2-T2-04` | Tier 2 | Middleware Guard | HTTP 401 on protected routes when token is missing |
| `TC-R2-T3-01` | Tier 3 | End-to-End Pipeline | Ingestion -> D1 -> API -> Frontend state rendering without fallback |
| `TC-R2-T3-02` | Tier 3 | Hardcode Decoupling | Complete decoupling from static SEED arrays |

### Recommendations for Implementer
1. **Refactor `events.ts` Auto-Seeding**: Separate the `if` check for `events` and `calendar_events` so each table seeds independently when empty.
2. **Refactor `dashboard.ts` Property Mappings**: Update `type=earnings`, `type=auto-news`, `type=futures`, and `type=macro` handlers to explicitly format returned objects with camelCase property aliases expected by React frontend components.
3. **Verify Auth Middleware Handling**: Ensure test suites test both authenticated (with JWT token) and unauthenticated HTTP calls.
