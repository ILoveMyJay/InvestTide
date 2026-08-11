# Technical Analysis Report: Requirement R1 (Cron Worker Event Promoter & D1 Persistence)

## 1. Executive Summary

Requirement R1 aims to upgrade the `cron-worker` background task system (`stockscope-cron`) so that it automatically filters, identifies, and promotes high-value news and macro events from multi-channel financial feeds (Wallstreetcn, Eastmoney, CNBC, MarketWatch, FRED, FedWatch, etc.).

When a polled news or data item satisfies the promotion criteria:
- **`relevanceScore >= 80`**, OR
- Contains key high-impact keywords: **`并购`** (M&A), **`重组`** (Restructuring), **`政策`** (Policy), **`美联储决议`** (Fed Resolution / FOMC),

The Event Promoter engine automatically constructs structured `EventItem` and `CalendarItem` records and batch-persists them into Cloudflare D1 tables (`events`, `calendar_events`, and `auto_events` with `is_promoted = 1`).

---

## 2. Cloudflare D1 Schema & Database Architecture

The D1 database (`stockscope-db`, ID `f6a370fc-f012-4d97-8245-415f895c80f3`) is configured in `schema.sql` and bound via `wrangler.toml` (`cron-worker`) and `wrangler.jsonc` (`Pages`).

### 2.1 Table Definitions & Relationships

1. **`events` Table (Major Events Timeline)**
   ```sql
   CREATE TABLE IF NOT EXISTS events (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     time TEXT NOT NULL,
     date TEXT NOT NULL,
     category TEXT NOT NULL,         -- 'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma'
     impact TEXT NOT NULL,           -- 'positive' | 'negative' | 'neutral'
     score INTEGER NOT NULL,         -- 1 to 5 scale
     summary TEXT NOT NULL,
     transmission_logic TEXT NOT NULL,
     related_stocks TEXT DEFAULT '[]', -- JSON string array
     source TEXT,
     source_level TEXT,             -- 'L1' | 'L2'
     source_url TEXT,
     link_verified INTEGER DEFAULT 0,
     benefited_sectors TEXT DEFAULT '[]', -- JSON string array
     created_at TEXT DEFAULT (datetime('now')),
     updated_at TEXT DEFAULT (datetime('now'))
   );
   ```

2. **`calendar_events` Table (Financial Calendar)**
   ```sql
   CREATE TABLE IF NOT EXISTS calendar_events (
     id TEXT PRIMARY KEY,
     date TEXT NOT NULL,             -- YYYY-MM-DD
     time TEXT NOT NULL,             -- HH:mm or '全天'
     event TEXT NOT NULL,
     country TEXT NOT NULL,          -- '中国' | '美国' | 'A股' | '美股' | '全球'
     importance TEXT DEFAULT 'high', -- 'high' | 'medium' | 'low'
     forecast TEXT,
     previous TEXT,
     created_at TEXT DEFAULT (datetime('now'))
   );
   ```

3. **`auto_events` Table (Raw & Scored Collected Feeds)**
   ```sql
   CREATE TABLE IF NOT EXISTS auto_events (
     id TEXT PRIMARY KEY,
     title TEXT NOT NULL,
     content TEXT,
     source TEXT NOT NULL,
     source_url TEXT,
     published_at TEXT NOT NULL,
     category TEXT DEFAULT 'general',
     relevance_score INTEGER DEFAULT 0,
     keywords TEXT DEFAULT '[]',
     impact TEXT DEFAULT 'neutral',
     is_promoted INTEGER DEFAULT 0,  -- 0 = raw/auto only, 1 = promoted to events table
     created_at TEXT DEFAULT (datetime('now'))
   );
   ```

---

## 3. Existing Cron Worker Architecture Audit

### 3.1 Directory Structure & File Map
- `cron-worker/src/index.ts`: Cron entry point (`runCron`, `fetch`, `scheduled`).
- `cron-worker/src/types.ts`: TypeScript interfaces (`RawNewsItem`, `ScoredNewsItem`, `Env`, etc.).
- `cron-worker/src/filter.ts`: Keyword rule matching (`KEYWORD_RULES`), scoring (`scoreAndFilter`), sentiment (`determineImpact`).
- `cron-worker/src/dedup.ts`: Bigram Jaccard similarity deduplication (`deduplicateAgainstDb`).
- `cron-worker/src/sources/`:
  - `wallstreetcn.ts`: WSCN global live news API.
  - `eastmoney-news.ts`: Eastmoney columns (350 domestic, 351 intl, 352 securities).
  - `cnbc.ts`: CNBC Top News & Tech RSS feeds.
  - `marketwatch.ts`: MarketWatch Top Stories RSS feed.
  - `fred.ts`: St. Louis Fed FRED API (Core PCE, CPI, Unemployment).
  - `fedwatch.ts`: CME FedWatch rate probabilities.
  - `eastmoney-earnings.ts` & `eastmoney-futures.ts`: Structured financial market data.

### 3.2 Current Pipeline Flaws & Gaps for Requirement R1
1. **No Event Promoter Module**: Currently, `index.ts` calls `writeAutoEvents()` to insert all `uniqueNews` into `auto_events`. It never checks for high relevance (`>=80`) or major keywords, never sets `is_promoted = 1`, and never writes to `events` or `calendar_events`.
2. **Missing Field `is_promoted` in `writeAutoEvents` SQL**: The SQL statement in `writeAutoEvents` currently inserts 10 columns and omits `is_promoted`.
3. **Missing Category Mapping**: `ScoredNewsItem['category']` uses `'tech' | 'macro' | 'policy' | 'earnings' | 'ma' | 'general'`, whereas `EventItem['category']` uses `'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma'`.

---

## 4. Event Promoter Engine Specification

### 4.1 Promoter Trigger Criteria
An item in `scoredNews` triggers promotion if:
$$\text{Promote} = (\text{relevanceScore} \ge 80) \lor (\text{text contains } \{\text{"并购"}, \text{"重组"}, \text{"政策"}, \text{"美联储决议"}, \text{"FOMC"}, \text{"利率决议"}\})$$

### 4.2 Field Transformation Matrix

| `EventItem` Field | Source / Logic Formula |
|---|---|
| `id` | `evt-auto-${item.id}` |
| `title` | `item.title` |
| `time` | ISO date-time formatted as `YYYY-MM-DD HH:mm` |
| `date` | `YYYY-MM-DD` derived from `item.publishedAt` |
| `category` | `ma` $\to$ `'ma'`, `policy` $\to$ `'policy'`, `macro` (if Fed/FOMC) $\to$ `'fomc'` else `'liquidity'`, `earnings`/`tech` $\to$ `'capex'`, `general` $\to$ `'policy'` |
| `impact` | `item.impact` (`'positive' \| 'negative' \| 'neutral'`) |
| `score` | `relevanceScore >= 90 ? 5 : 4` (1-5 integer scale for major events timeline) |
| `summary` | `item.content` (fallback to `item.title` if empty) |
| `transmissionLogic` | Template-driven logic based on category & matched keywords (e.g. M&A valuation logic, Fed interest rate discount factor logic, policy industry supply logic, CapEx infrastructure logic) |
| `relatedStocks` | Extracted tickers (e.g. `NVDA`, `MSFT`, `GOOGL`, `META`, `AMZN`, `AMD`, `300506.SZ`, `600438.SS`, `688836.SS`) or default sector symbols |
| `source` | Source name (`'华尔街见闻'`, `'东方财富'`, `'CNBC'`, `'MarketWatch'`, `'FRED'`) |
| `sourceLevel` | `'L1'` for official feeds (FRED, Exchange announcements, WSCN), `'L2'` for syndicates |
| `sourceUrl` | `item.sourceUrl` |
| `linkVerified` | `item.sourceUrl ? 1 : 0` |
| `benefitedSectors` | Array of sector tags inferred from category/keywords (e.g. `['AI算力', 'GPU服务器']`, `['美联储降息', '科技成长']`, `['并购重组', '固态存储']`) |

### 4.3 Calendar Event Promoter Criteria
An item also triggers creation of a `CalendarItem` in `calendar_events` if it involves scheduled dates or key macro/earnings/policy events:
- Contains keywords: `美联储`, `FOMC`, `议息`, `PCE`, `CPI`, `非农`, `财报`, `IPO`, `申购`, `决议`
- Fields:
  - `id`: `cal-auto-${item.id}`
  - `date`: `YYYY-MM-DD`
  - `time`: `HH:mm` or `'全天'`
  - `event`: `item.title`
  - `country`: Inferred from source/text (`'中国'`, `'美国'`, `'A股'`, `'美股'`, `'全球'`)
  - `importance`: `'high'`

---

## 5. D1 Batch Insertion & Persistence Architecture

Cloudflare D1 `db.batch()` executes an array of prepared statements atomically.

### 5.1 Proposed Module: `promoter.ts`

Create `cron-worker/src/promoter.ts`:
1. `isPromotedEvent(item: ScoredNewsItem): boolean`
2. `transformToEventItem(item: ScoredNewsItem): EventItem`
3. `transformToCalendarItem(item: ScoredNewsItem): CalendarItem`
4. `writePromotedEvents(db: D1Database, items: ScoredNewsItem[]): Promise<{ eventsAdded: number, calendarAdded: number }>`

### 5.2 Updated Execution Workflow in `cron-worker/src/index.ts`

```
[1. Fetch Feeds] -> [2. Score & Filter] -> [3. Deduplicate vs DB]
                                                   |
                                                   v
                                       [4. Event Promoter Engine]
                                        /                        \
                                       v                          v
                     Write to `auto_events`              Write to `events` &
                     (is_promoted = 1 or 0)               `calendar_events`
                                                                  |
                                                                  v
                                                        [5. Log & Finish]
```

---

## 6. Detailed Code Design & Proposed Implementation Diffs

### 6.1 `cron-worker/src/promoter.ts` (New File Design)

```typescript
import type { ScoredNewsItem } from './types';

export interface EventItemRecord {
  id: string;
  title: string;
  time: string;
  date: string;
  category: 'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma';
  impact: 'positive' | 'negative' | 'neutral';
  score: number;
  summary: string;
  transmissionLogic: string;
  relatedStocks: string[];
  source: string;
  sourceLevel: 'L1' | 'L2';
  sourceUrl?: string;
  linkVerified: number;
  benefitedSectors: string[];
}

export interface CalendarItemRecord {
  id: string;
  date: string;
  time: string;
  event: string;
  country: string;
  importance: string;
  forecast?: string;
  previous?: string;
}

const PROMOTER_KEYWORDS = [/并购/, /重组/, /政策/, /美联储决议/, /FOMC/, /利率决议/];

export function isPromotedEvent(item: ScoredNewsItem): boolean {
  if (item.relevanceScore >= 80) return true;
  const text = `${item.title} ${item.content ?? ''}`;
  return PROMOTER_KEYWORDS.some((kw) => kw.test(text));
}

// ... logic to build transmissionLogic, stock symbols, benefited sectors, and batch insertion ...
```

### 6.2 Modifications to `cron-worker/src/index.ts`
- Import `writePromotedEvents` from `./promoter`.
- Update `writeAutoEvents` to include `is_promoted` column.
- In `runCron`:
  ```typescript
  // 4. 写入新事件到 auto_events 并进行重大事件提升
  if (uniqueNews.length > 0) {
    await writeAutoEvents(env.DB, uniqueNews);
    const promoterRes = await writePromotedEvents(env.DB, uniqueNews);
    console.log(`[promoter] 提升写入 ${promoterRes.eventsAdded} 条重大事件, ${promoterRes.calendarAdded} 条日历事件`);
    totalEventsWritten = uniqueNews.length;
  }
  ```

---

## 7. Verification Method

1. **Static Analysis & Typecheck**:
   - Run `npx tsc --noEmit` in `cron-worker/` to verify TypeScript compilation.
2. **Local Worker Invocation**:
   - Run `npx wrangler dev` in `cron-worker/` or hit the `fetch` trigger via `http://localhost:8787/`.
3. **D1 Table Query Verification**:
   - Run `npx wrangler d1 execute stockscope-db --command "SELECT id, title, category, relevance_score, is_promoted FROM auto_events WHERE is_promoted = 1 LIMIT 10;"`
   - Run `npx wrangler d1 execute stockscope-db --command "SELECT id, title, category, score, source FROM events ORDER BY created_at DESC LIMIT 10;"`
   - Run `npx wrangler d1 execute stockscope-db --command "SELECT id, event, date, country FROM calendar_events ORDER BY created_at DESC LIMIT 10;"`

---
