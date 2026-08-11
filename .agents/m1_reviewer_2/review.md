# Code Review Report — Milestone 1 AI News & Social Sentiment APIs

**Reviewer**: `m1_reviewer_2`  
**Date**: 2026-08-11  
**Scope**: `functions/api/news.ts`, `functions/api/social-sentiment.ts`  
**Verdict**: **REQUEST_CHANGES**

---

## Review Summary

While the worker successfully implemented multi-source aggregation (SerpAPI, Tavily, Bocha, WallStreetCN, EastMoney, CNBC, Reddit, X), edge function request handlers (`onRequestGet`), and zero-config fallback mechanisms, our adversarial review identified **critical correctness defects** in sentiment calculation word boundary matching, news deduplication ordering, and ticker symbol regex safety that require remediation before Milestone 1 approval.

---

## Findings

### 1. [Major / Correctness] Sentiment Calculation Word Boundary Defect (`functions/api/social-sentiment.ts`)

- **Location**: `functions/api/social-sentiment.ts`, lines 25–26
- **Observation**:
  ```ts
  const BULLISH_WORDS = [/bullish/i, /call/i, /moon/i, /buy/i, /long/i, /surging/i, /beat/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/, /利好/];
  const BEARISH_WORDS = [/bearish/i, /put/i, /crash/i, /sell/i, /short/i, /dump/i, /miss/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/, /利空/];
  ```
- **Why this is a problem**:
  English terms like `/call/i`, `/put/i`, `/long/i`, `/short/i`, `/miss/i` lack `\b` (word boundary) constraints. As a result, standard text matching triggers false positive sentiment hits on common English words:
  - `"computer"`, `"input"`, `"output"` match `/put/i` (counted as **Bearish**)
  - `"mission"`, `"dismiss"` match `/miss/i` (counted as **Bearish**)
  - `"shortage"`, `"shortcut"` match `/short/i` (counted as **Bearish**)
  - `"recall"` matches `/call/i` (counted as **Bullish**)
  - `"along"`, `"belong"`, `"longitude"` match `/long/i` (counted as **Bullish**)
- **Impact**: Any technical discussion containing words like "computer output", "mission statement", or "shortage" will skew the sentiment analysis heavily towards Bearish.
- **Suggestion**: Use word boundaries for English terms: `/\bcall\b/i`, `/\bput\b/i`, `/\blong\b/i`, `/\bshort\b/i`, `/\bmiss\b/i`, `/\bbuy\b/i`, `/\bbeat\b/i`.

---

### 2. [Major / Algorithmic Defect] Deduplication Order Defect in News Pipeline (`functions/api/news.ts`)

- **Location**: `functions/api/news.ts`, lines 346–364
- **Observation**:
  ```ts
  // rawItems contains [serpapi, tavily, bocha, wallstreetcn, eastmoney, cnbc]
  let processed = deduplicateNews(rawItems);
  processed.sort((a, b) => b.relevanceScore - a.relevanceScore || ...);
  ```
- **Why this is a problem**:
  `deduplicateNews` iterates sequentially through `rawItems`. When two news items exceed the Bigram Jaccard similarity threshold ($J > 0.6$), the first item encountered is kept and subsequent matches are discarded. Because deduplication is executed **BEFORE** sorting by `relevanceScore` or timestamp, an earlier fallback source item (e.g. WallStreetCN short flash snippet) will drop a higher-scoring, richer AI search result (e.g. Tavily/SerpAPI article) if processed first.
- **Impact**: Quality and relevance of aggregated news results are degraded by keeping inferior duplicate entries.
- **Suggestion**: Sort `rawItems` by `relevanceScore` (and secondarily `publishedAt`) **BEFORE** invoking `deduplicateNews(rawItems)`.

---

### 3. [Major / Safety] Unescaped Regex Pattern Injection in Community Search (`functions/api/social-sentiment.ts`)

- **Location**: `functions/api/social-sentiment.ts`, line 163
- **Observation**:
  ```ts
  const matched = items.filter((item: any) => {
    const text = (item.title || '') + (item.content_text || '');
    return new RegExp(symbol, 'i').test(text);
  });
  ```
- **Why this is a problem**:
  Constructing `new RegExp(symbol, 'i')` directly from user input without escaping regex special characters can cause:
  1. Syntax errors on symbols with special characters like `BRK/B`, `(AAPL)`, `[NVDA]`.
  2. Wildcard matching where `.` matches any character (e.g. `BRK.A` matches `BRKXA`).
- **Impact**: Causes community sentiment search to silently fail (returning 0 items) when queries contain regex special characters.
- **Suggestion**: Use `text.toLowerCase().includes(symbol.toLowerCase())` or escape regex special characters before instantiation.

---

### 4. [Minor / Facade Code] Static Hardcoded Metric Value (`functions/api/social-sentiment.ts`)

- **Location**: `functions/api/social-sentiment.ts`, line 245
- **Observation**:
  ```ts
  volumeChangeYoY: 28.4
  ```
- **Why this is a problem**:
  `volumeChangeYoY` returns a fixed constant `28.4` for every symbol, market, and request.
- **Suggestion**: Compute a dynamic sentiment volume trend or explicitly label static metadata fields as estimated/simulated.

---

### 5. [Minor / Relevance Scoring] Search Query Match Omitted from Relevance Score (`functions/api/news.ts`)

- **Location**: `functions/api/news.ts`, lines 43–69 (`calculateScoreAndSentiment`)
- **Observation**:
  `calculateScoreAndSentiment` evaluates text against a fixed list of `KEYWORD_RULES`. The user's actual search term (`query` parameter) is not passed to the scoring function, so matching the searched stock ticker (e.g., `TSLA`, `BABA`, `600519`) does not boost relevance scoring unless it happens to be pre-listed in `KEYWORD_RULES`.
- **Suggestion**: Pass `query` into `calculateScoreAndSentiment` and add a relevance boost when `title` or `content` matches terms from `query`.

---

## Verified Claims

| Claim | Source / File | Method | Result |
|-------|--------------|--------|--------|
| Vite build succeeds without errors | `package.json` | Ran `npm run build` | **PASS** (dist/ created in 43.09s) |
| Zero-config fallback works when API keys missing | `functions/api/news.ts`, `functions/api/social-sentiment.ts` | Evaluated handlers with empty `env` | **PASS** (wallstreetcn, eastmoney, cnbc, reddit fallback active) |
| Bigram Jaccard deduplication formula implemented | `functions/api/news.ts:79-101` | Analyzed $J > 0.6$ logic | **PASS** (correct formula, but pre-sort order bug exists) |
| Quantitative sentiment score calculation | `functions/api/social-sentiment.ts:28-44` | Traced score calculation | **FAIL** (false positive regex hits without `\b`) |
| Multi-market & ticker format support | `src/utils/ticker.js` | Verified symbol parsing | **PASS** (sh, sz, bj, hk, us, jp, kr, tw supported) |

---

## Coverage & Stress-Test Assessment

- **Edge Case Execution**: Handlers properly handle missing parameters and network timeouts (`AbortSignal.timeout`).
- **Error Boundaries**: Try/catch blocks ensure edge functions return JSON error responses rather than 500 crashes.
- **Vulnerability Surface**: Identified unescaped regex instantiation in community filtering and false-positive sentiment word matching.

---

## Final Recommendation

Issue verdict **REQUEST_CHANGES**. The worker (`m1_worker_1`) should resolve Finding 1 (word boundaries in sentiment regex), Finding 2 (sort before deduplication), and Finding 3 (escaped regex matching in community sentiment search).
