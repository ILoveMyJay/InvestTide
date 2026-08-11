# StockScope Data Ingestion & D1 Schema Survey (R1 Cron Worker Promoter & Persistence)

## Executive Summary
This report presents a thorough investigation of the Data Ingestion pipeline (`cron-worker`) and Cloudflare D1 database schema (`events`, `calendar_events`, `auto_events`, `cron_logs`). It evaluates the keyword scoring, title deduplication, event promotion criteria, and D1 persistence mechanisms. Finally, it recommends the optimal test runner infrastructure and provides comprehensive Tier 1 (Feature Coverage) and Tier 2 (Boundary & Corner Cases) test specifications for R1.

---

## 1. Codebase Architecture & Key Files

### 1.1 Ingestion Component Overview
The ingestion process is implemented as a scheduled Cloudflare Worker located in `cron-worker/`:
- **`cron-worker/src/index.ts`**: Core entry point handling scheduled triggers and on-demand HTTP fetch requests. Manages source fetching (`eastmoney`, `wallstreetcn`, `cnbc`, `marketwatch`, `fred`, `fedwatch`), pipeline invocation, database writes, and logging.
- **`cron-worker/src/filter.ts`**: Keyword scoring engine (`scoreAndFilter`). Evaluates news titles and content against 4 tier rules, calculates `relevanceScore` (capped at 100), assigns category, determines sentiment impact (`positive`, `negative`, `neutral`), and filters out items with `relevanceScore < 30`.
- **`cron-worker/src/dedup.ts`**: Database-backed title deduplication (`deduplicateAgainstDb`). Fetches titles from D1 `auto_events` created in the last 24 hours, computes 2-character bigram Jaccard similarity, and drops items with similarity > 0.6.
- **`cron-worker/src/promoter.ts`**: Event Promoter engine (`isPromotedEvent`, `isCalendarEvent`, `transformToEventItem`, `transformToCalendarItem`, `writePromotedEvents`). Identifies high-priority events, formats them into structured `EventItemRecord` and `CalendarItemRecord`, updates `is_promoted = 1` in `auto_events`, and performs batch insertion into `events` and `calendar_events` tables.
- **`cron-worker/src/types.ts`**: TypeScript interfaces defining `RawNewsItem`, `ScoredNewsItem`, `EventItemRecord`, `CalendarItemRecord`, `FuturesPosition`, `EarningsData`, `MacroIndicator`, and environment bindings `Env`.
- **`cron-worker/wrangler.toml`**: Cloudflare Worker config binding D1 database `stockscope-db` (binding `DB`).

---

## 2. Cloudflare D1 Database Schema Analysis

The database schema (`schema.sql`) defines the key persistence tables:

### 2.1 `auto_events` Table (Raw Filtered Ingestion Stream)
- `id` (TEXT PRIMARY KEY): Unique event identifier (format `auto-{timestamp}-{random}`).
- `title` (TEXT NOT NULL): Headline text.
- `content` (TEXT): Detailed body text.
- `source` (TEXT NOT NULL): Data source identifier (`eastmoney`, `wallstreetcn`, `cnbc`, `marketwatch`).
- `source_url` (TEXT): Original news link.
- `published_at` (TEXT NOT NULL): Source publication datetime ISO string.
- `category` (TEXT DEFAULT 'general'): Primary category (`tech`, `macro`, `policy`, `earnings`, `ma`, `general`).
- `relevance_score` (INTEGER DEFAULT 0): Calculated keyword score (30 to 100).
- `keywords` (TEXT DEFAULT '[]'): JSON array of matched keyword strings.
- `impact` (TEXT DEFAULT 'neutral'): Sentiment analysis result (`positive`, `negative`, `neutral`).
- `is_promoted` (INTEGER DEFAULT 0): Flag indicating promotion to major event (1 = promoted, 0 = normal).
- `created_at` (TEXT DEFAULT (datetime('now'))): Ingestion timestamp.

### 2.2 `events` Table (Major Promoted Events Timeline)
- `id` (TEXT PRIMARY KEY): Format `evt-auto-{item.id}`.
- `title` (TEXT NOT NULL): Headline text.
- `time` (TEXT NOT NULL): Formatted datetime string (`YYYY-MM-DD HH:mm`).
- `date` (TEXT NOT NULL): Date string (`YYYY-MM-DD`).
- `category` (TEXT NOT NULL): Category enum (`capex`, `fomc`, `policy`, `liquidity`, `ma`).
- `impact` (TEXT NOT NULL): Sentiment (`positive`, `negative`, `neutral`).
- `score` (INTEGER NOT NULL): Importance rating (1 to 5; mapped as score >= 90 -> 5, >= 80 -> 4, else 3).
- `summary` (TEXT NOT NULL): Content summary or title fallback.
- `transmission_logic` (TEXT NOT NULL): Rules-based market impact rationale.
- `related_stocks` (TEXT DEFAULT '[]'): JSON array of related stock symbols (e.g. `["NVDA", "MSFT"]`).
- `source` (TEXT): Display name (`东方财富`, `华尔街见闻`, `CNBC`, `MarketWatch`).
- `source_level` (TEXT): Source authority tier (`L1` for official announcements / WallStreetCN, `L2` otherwise).
- `source_url` (TEXT): Original URL link.
- `link_verified` (INTEGER DEFAULT 0): Link verification status (1 if URL present, 0 otherwise).
- `benefited_sectors` (TEXT DEFAULT '[]'): JSON array of sector names.
- `created_at` / `updated_at`: Timestamps.

### 2.3 `calendar_events` Table (Financial Calendar Dimension)
- `id` (TEXT PRIMARY KEY): Format `cal-auto-{item.id}`.
- `date` (TEXT NOT NULL): Event date (`YYYY-MM-DD`).
- `time` (TEXT NOT NULL): Event time (`HH:mm` or `全天`).
- `event` (TEXT NOT NULL): Event title.
- `country` (TEXT NOT NULL): Target market / country (`美国`, `美股`, `中国`, `A股`, `全球`).
- `importance` (TEXT DEFAULT 'high'): Event importance level.
- `forecast` / `previous` (TEXT): Optional metric estimates.

### 2.4 `cron_logs` Table (Audit & Execution Metrics)
- `id` (INTEGER PRIMARY KEY AUTOINCREMENT).
- `run_at` (TEXT NOT NULL): Run timestamp.
- `sources_fetched` (TEXT NOT NULL): JSON metric map per source `{ ok, count, ms }`.
- `events_added` (INTEGER DEFAULT 0): Count of news written.
- `duration_ms` (INTEGER): Total execution duration in ms.

---

## 3. Ingestion Pipeline Mechanics: Scoring, Filtering & Deduplication

### 3.1 Keyword Scoring (`filter.ts`)
- **Scoring Tiers**:
  - **T1 Core Targets & Central Banks** (+40 / +35 / +30): NVDA, 英伟达, AMD, MSFT, 降息, 加息, 美联储, FOMC, 利率决议, 财报, 业绩, 营收超预期.
  - **T2 Themes & Policy** (+25 / +20): AI, 人工智能, GPU, 算力, HBM, CapEx, 资本开支, 数据中心, 并购, 收购, 重组, M&A, 出口管制, 制裁, 关税.
  - **T3 Macro & Supply Chain** (+15 / +10): PCE, CPI, 通胀, 非农, 光模块, CPO, 服务器, 存储, 北向资金, 韩国, 三星, 海力士.
  - **T4 Broad Market** (+5): 美股, 科技股, 纳斯达克.
- **Score Computation**: `cappedScore = Math.min(totalScore, 100)`. Items with `cappedScore < 30` are filtered out.

### 3.2 Title Deduplication (`dedup.ts`)
- Queries `auto_events` for existing titles in the past 24 hours (`created_at > datetime('now', '-24 hours')`).
- Tokenizes title into 2-character bigrams.
- Calculates Jaccard similarity: `J(A, B) = |A ∩ B| / |A ∪ B|`.
- If similarity > 0.6 against existing item with same `source` and `date`, the item is discarded as a duplicate.

### 3.3 Event Promotion Criteria (`promoter.ts`)
An item is promoted if:
1. `item.relevanceScore >= 80` **OR**
2. Title/content matches any high-impact keyword: `/并购/`, `/重组/`, `/政策/`, `/美联储决议/`, `/FOMC/`, `/利率决议/`.

If promoted:
- Marked `is_promoted = 1` in `auto_events`.
- Transformed & written to `events`.
- If matching calendar keywords (`/美联储/`, `/FOMC/`, `/议息/`, `/PCE/`, `/CPI/`, `/非农/`, `/财报/`, `/IPO/`, `/申购/`, `/决议/`), transformed & written to `calendar_events`.

---

## 4. Test Infrastructure Assessment

### 4.1 Current Project Setup
- Root `package.json` and `cron-worker/package.json` currently do NOT contain any installed test runners (no Vitest, Jest, or Mocha).

### 4.2 Recommendation for E2E & Unit Testing
1. **Vitest + `@cloudflare/vitest-pool-workers` / Miniflare**:
   - Provides full Cloudflare Workers runtime simulation with D1 SQLite bindings in Node.js.
   - Allows direct execution of `runCron()`, `writeAutoEvents()`, and `writePromotedEvents()` against an isolated in-memory D1 database.
2. **On-Demand Worker Execution via `wrangler dev` (E2E Integration)**:
   - `cron-worker/src/index.ts` exposes a `fetch()` default handler that triggers `runCron()` on HTTP requests to `http://localhost:8787/`.
   - Returns JSON response containing `{ success: true, durationMs, eventsWritten }`.
   - Allows E2E validation of D1 state after HTTP execution.

---

## 5. R1 Test Case Specifications

### 5.1 Tier 1: Feature Coverage Specifications

| Test ID | Test Name | Target Function / Module | Test Description / Input | Expected Result |
|---|---|---|---|---|
| **T1-01** | High Relevance Score Promotion | `isPromotedEvent` / `writePromotedEvents` | News item with `relevanceScore = 85` (e.g. NVDA + CapEx + AI). | `isPromotedEvent` returns `true`. Written to `auto_events` (`is_promoted = 1`) and `events` (`score = 4`). |
| **T1-02** | Keyword-Triggered Promotion | `isPromotedEvent` / `promoter.ts` | News item with `relevanceScore = 55` matching keyword `并购`. | `isPromotedEvent` returns `true`. Written to `auto_events` (`is_promoted = 1`) and `events`. |
| **T1-03** | Normal News Ingestion | `scoreAndFilter` / `promoter.ts` | Tech news item with `relevanceScore = 45` and no promoter keywords. | `isPromotedEvent` returns `false`. Written to `auto_events` (`is_promoted = 0`). Not in `events`. |
| **T1-04** | Low Relevance Filtering | `scoreAndFilter` | Off-topic item with `relevanceScore = 0` (e.g. "天气预报"). | Item filtered out by `scoreAndFilter`. Zero D1 database writes. |
| **T1-05** | Dual Event & Calendar Promotion | `isPromotedEvent` & `isCalendarEvent` | News item "美联储决议宣布降息25个基点" (score 85). | Promoted to both `events` (`category = 'fomc'`) and `calendar_events` (`importance = 'high'`). |
| **T1-06** | Execution Logging Verification | `writeCronLog` / `runCron` | Successful execution of `runCron()`. | `cron_logs` table records execution entry with `duration_ms > 0` and accurate metrics. |

### 5.2 Tier 2: Boundary & Corner Cases Specifications

| Test ID | Test Name | Target Function / Module | Test Description / Input | Expected Result |
|---|---|---|---|---|
| **T2-01** | Boundary Score Distinction (80 vs 79) | `isPromotedEvent` | Item A (`score = 80`), Item B (`score = 79`), neither with promoter keywords. | Item A `isPromotedEvent` = true. Item B `isPromotedEvent` = false. |
| **T2-02** | Jaccard Title Deduplication Threshold | `deduplicateAgainstDb` | Item 1: "英伟达发布最新AI芯片架构"; Item 2: "英伟达发布最新AI芯片架构细节" (Jaccard > 0.6). | Item 2 recognized as duplicate and suppressed. Only Item 1 persisted. |
| **T2-03** | Missing Content Field Handling | `transformToEventItem` | Item with `title` provided, but `content = undefined`. | System gracefully defaults `summary = title` without runtime errors. |
| **T2-04** | Invalid Publication Date String | `parseDateTime` | Item with invalid date string `publishedAt = "bad-date"`. | Graceful fallback to `new Date()`. Output format matches `YYYY-MM-DD HH:mm`. |
| **T2-05** | Fresh D1 Database Execution | `deduplicateAgainstDb` / `runCron` | Running ingestion on empty D1 tables. | Handles 0 existing rows without SQL exception; populates initial records. |
| **T2-06** | D1 Batch Limit Chunking Safety | `writePromotedEvents` | Large batch of 120 promoted items processed at once. | Batch statements executed in chunks of 50 (`CHUNK_SIZE = 50`), avoiding D1 parameter limit overflow. |
| **T2-07** | Special Character & SQL Injection Escaping | `writeAutoEvents` / `writePromotedEvents` | News title containing `'`, `"`, `<script>`, and Unicode emojis. | Parameterized queries prevent SQL injection; JSON fields format safely. |

---

## 6. Summary & Recommendations for E2E Implementation Track
1. **Pipeline Integration**: Ensure `cron-worker/src/index.ts` imports and invokes `writePromotedEvents(env.DB, uniqueNews)` inside `runCron()`.
2. **Testing Harness Setup**: Add `vitest` and `@cloudflare/vitest-pool-workers` or Node test runner to execute unit/integration specs against D1 in-memory SQLite tables.
3. **Verification**: Validate end-to-end flow from raw ingestion -> scoring -> dedup -> auto_events -> promoter -> events / calendar_events -> cron_logs.
