# Handoff Report — explorer_1

## 1. Observation
1. **Ticker & Market Format Handling**:
   - `src/utils/constants.js:2-28`: `INDEX_MAP` maps indices to secids (`1.000001`, `0.399001`, `100.N225`, `100.KS11`, `100.HSI`, `100.NDX`). `getSecId(code)` handles A-share rules (codes starting with `6`, `9`, `000688` mapped to `1.code`, others to `0.code`).
   - `functions/api/quote.ts:3-6` and `functions/api/kline.ts:3-10`: Directly fetch EastMoney API using `secids` / `secid` parameter (e.g. `push2.eastmoney.com/api/qt/ulist.np/get?secids=1.600519...`).
   - `functions/api/krx-flow.ts:38-48`: Uses Yahoo-style tickers (`005930.KS`, `000660.KS`) in static JSON payload for Korean chip giants.

2. **Quote Engine, Data Sources & Fallback Mechanisms**:
   - `src/services/api.js:98-140`: `fetchWithRetry` tries `/api/*` first; on failure, converts route to direct EastMoney URL via `getDirectEastmoneyUrl(url)` and makes a client-side JSONP request (`fetchJsonp`), followed by in-memory `dataCache` fallback.
   - `cron-worker/src/sources/fred.ts:20-27`: Gracefully falls back when `FRED_API_KEY` is missing without crashing.
   - `cron-worker/src/sources/fedwatch.ts:44-55`: Gracefully falls back to hardcoded 2026-09-17 FOMC probabilities if CME API fetch fails.
   - `cron-worker/src/sources/eastmoney-earnings.ts:72-85`: Falls back to static `fallbackMap` for 8 tech giants (`NVDA`, `INTC`, `AMD`, `WDC`, `MSFT`, `GOOGL`, `META`, `AMZN`) if EastMoney API returns no data.
   - `functions/api/events.ts:472-475` & `functions/api/dashboard.ts:21-41`: Falls back gracefully to seed/mock data if Cloudflare D1 database (`context.env.DB`) is not bound.
   - Yahoo Finance API (`query1.finance.yahoo.com`) and AkShare Python proxy/API are currently absent in both `functions/api/` and `src/services/`.

3. **News & Sentiment Engine**:
   - `cron-worker/src/index.ts:333-353`: Fetches news from 4 active sources: `eastmoney-news`, `wallstreetcn`, `cnbc`, `marketwatch`.
   - `cron-worker/src/filter.ts:17-116`: Uses a 4-tier keyword scoring system (T1-T4, 5-40 pts). Filters items with score < 30.
   - `cron-worker/src/dedup.ts:42-102`: Uses 2-char bigram Jaccard similarity (> 0.6) against `auto_events` table (last 24h).
   - `cron-worker/src/promoter.ts:36-40`: Automatically promotes items with score >= 80 or M&A/Policy/FOMC keywords to `events` and `calendar_events` tables.
   - `functions/api/flash-news.ts:1-180`: Aggregates WallStreetCN and EastMoney real-time flash news with 30s Edge Cache and title deduplication.
   - `SerpAPI`, `Tavily`, `Bocha`, `Reddit`, and `X` (Twitter) integration are currently absent in `cron-worker/src/sources/` and `functions/api/`.

4. **Database Schema (`schema.sql`)**:
   - Contains 10 tables: `users`, `watchlist`, `user_settings`, `events`, `calendar_events`, `auto_events`, `macro_indicators`, `earnings_tracker`, `futures_positioning`, `cron_logs`.
   - Missing tables requested in R2: `fund_flow_daily` and `dde_indicators`.

## 2. Logic Chain
1. **From Observation 1**: The current system relies on EastMoney's numerical market prefix (`1.` for Shanghai, `0.` for Shenzhen/Beijing, `100.` for Global indices). However, it lacks a unified parser for cross-market tickers (`sh`, `sz`, `hk`, `us`, `jp`, `kr`, `tw`, `etf`) and bidirectional conversion between EastMoney `secid` and Yahoo Finance ticker formats.
2. **From Observation 2**: Quote requests use Pages Functions (`/api/*`) with client-side JSONP fallback to EastMoney. No Yahoo Finance or AkShare integration exists yet. Missing API key fallback pattern is well established in `fred.ts`, `fedwatch.ts`, and `eastmoney-earnings.ts` via early check + fallback return values.
3. **From Observation 3**: The news ingestion system in `cron-worker` has a structured 4-stage pipeline (Fetch -> Score/Filter -> Bigram Dedup -> DB/Promote). Extending news sources to SerpAPI, Tavily, Bocha, Reddit, and X requires implementing additional source fetchers conforming to this pipeline with fallback when API Keys are unconfigured.
4. **From Observation 4**: To support DDE & main fund flow analysis (R2 requirement), D1 database migrations must add `fund_flow_daily` and `dde_indicators` tables.

## 3. Caveats
- No caveats. All API routes, cron worker scripts, database schema, and frontend data flow components were directly inspected from source files.

## 4. Conclusion
The StockScope codebase has a clean Cloudflare Pages Functions + Workers Cron architecture. Expanding to multi-market quotes, multi-source AI news (SerpAPI/Tavily/Bocha/Reddit/X), and DDE fund flow requires:
1. Standardizing multi-market ticker format parsing (`src/utils/constants.js`).
2. Adding Yahoo Finance & AkShare fallback adapters to `/api/quote` and `/api/kline`.
3. Adding AI search and social sentiment fetchers to `cron-worker/src/sources/` with Key-missing fallback.
4. Creating `fund_flow_daily` and `dde_indicators` tables in D1 schema.

## 5. Verification Method
- Inspect detailed analysis report written at `e:/aicode/qoder/finance/.agents/explorer_1/analysis.md`.
- Inspect source code files:
  - `src/utils/constants.js`
  - `functions/api/quote.ts`, `functions/api/kline.ts`, `functions/api/flash-news.ts`
  - `src/services/api.js`
  - `cron-worker/src/index.ts`, `filter.ts`, `dedup.ts`, `promoter.ts`
  - `schema.sql`
