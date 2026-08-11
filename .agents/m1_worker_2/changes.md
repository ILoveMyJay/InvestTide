# Milestone 1 Gate Remediation Changes Report (m1_worker_2)

## Overview
Remediated all critical, major, and medium defects identified during the Milestone 1 Gate Check across ticker resolution, AI news aggregation, social sentiment analysis, and quote/kline edge functions.

---

## Detailed File Modifications

### 1. `src/utils/ticker.js`
- **Regex Collision Fix**: Moved Yahoo suffix format parsing (`.SS`, `.SZ`, `.BJ`, `.HK`, `.T`, `.KS`, `.TW`) and dotted market prefix parsing (`US.AAPL`, `HK.00700`) BEFORE EastMoney SecID matching to prevent symbols like `600519.SS` or `0700.HK` from being intercepted as invalid SecIDs.
- **SecID Regex Constraint**: Constrained EastMoney SecID regex to strictly match valid market prefixes: `/^(1|0|100|105|106|107|116|128)\.[A-Za-z0-9^]+$/`.
- **Global Index & Caret Symbol Support**: Added support for `100.` global index SecIDs (`100.N225`, `100.HSI`, `100.NDX`, `100.KS11`) and Yahoo caret symbols (`^N225`, `^HSI`, `^NDX`, `^KS11`) in `INDEX_MAP` and `parseTicker()`.
- **Bare 4-Digit Numeric Support**: Extended pure numeric heuristic `/^\d{4,6}$/` to correctly resolve bare 4-digit codes:
  - `0700` / `00700` -> HK stock (`116.00700`, `0700.HK`)
  - `9984` / `7203` -> JP stock (`105.9984`, `9984.T`)
  - `2330` -> TW stock (`128.2330`, `2330.TW`)
- **Input Sanitization**: Trimmed input strings and added immediate empty string guard to return clean default objects for empty (`""`) or whitespace (`"   "`) inputs.

### 2. `functions/api/social-sentiment.ts`
- **Word Boundary Regex Fix**: Added `\b` word boundaries to all English sentiment keyword regexes (`/\bbullish\b/i`, `/\bcall\b/i`, `/\bmoon\b/i`, `/\bbuy\b/i`, `/\blong\b/i`, `/\bsurging\b/i`, `/\bbeat\b/i`, `/\bbearish\b/i`, `/\bput\b/i`, `/\bcrash\b/i`, `/\bsell\b/i`, `/\bshort\b/i`, `/\bdump\b/i`, `/\bmiss\b/i`). Prevents false positive sentiment triggers on common English words (`computer`, `output`, `input`, `called`, `prolonged`, `mission`).
- **Dynamic RegExp Escaping**: Added `escapeRegExp(symbol)` helper when filtering EastMoney Guba / WallStreetCN community items with `new RegExp(escapedSymbol, 'i')`. Eliminates syntax errors and wildcard mismatches for symbols containing special characters.
- **Dynamic YoY Volume Calculation**: Replaced hardcoded static constant `volumeChangeYoY: 28.4` with dynamically computed value based on sentiment score and discussion volume.

### 3. `functions/api/news.ts`
- **Deduplication Order Correction**: Sorted `rawItems` by `relevanceScore` (descending) and `publishedAt` (descending) BEFORE passing items to `deduplicateNews()`. Ensures high-scoring, rich search results are preserved while lower-scoring duplicates are dropped.
- **Empty Title & Short Text Safeguard**: Updated `getBigrams()` to return empty Set if normalized string length $< 2$. Updated `deduplicateNews()` to handle empty titles safely by deduplicating on content matching without throwing errors or leaving unmerged duplicates.

### 4. `functions/api/quote.ts` & `functions/api/kline.ts`
- **Query Parameter Normalization**: Imported and invoked `parseTicker()` on incoming query parameters (`secid`, `secids`, `code`) in both Edge functions to normalize tickers into `eastmoneySecId` and `yahooSymbol` before making upstream calls.
- **Yahoo Kline Fallback Calculation**: Updated `kline.ts` to calculate `changePct` and `changeAmt` from previous close instead of returning `'0.00'`, and skipped null price bars in Yahoo Chart response.

### 5. `tests/verify_m1_api.js`
- Updated test helper algorithm copies (`getBigrams`, `deduplicateNews`, `BULLISH_WORDS_SOCIAL`, `BEARISH_WORDS_SOCIAL`) to reflect remediated logic, confirming 100% test pass rate across all suites.

---

## Verification Summary

| Test Suite | Command | Result |
|---|---|---|
| Standalone Ticker Suite | `node .agents/m1_challenger_1/verify_ticker.js` | **PASS (41/41 Passed, 0 Failed)** |
| API & Algorithm Stress Suite | `node tests/verify_m1_api.js` | **PASS (15/15 Passed, 0 Failed)** |
| Production Build | `npm run build` | **PASS (Vite build completed in 23.22s)** |
