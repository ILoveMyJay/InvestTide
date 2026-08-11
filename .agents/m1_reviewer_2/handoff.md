# Handoff Report — Milestone 1 AI News & Social Sentiment APIs Code Review

**Agent**: `m1_reviewer_2`  
**Milestone**: Milestone 1  
**Working Directory**: `e:/aicode/qoder/finance/.agents/m1_reviewer_2/`  
**Verdict**: **REQUEST_CHANGES**

---

## 1. Observation

- **Build Execution Output**:
  - Command: `npm run build`
  - Result: Exit code 0. Generated `./dist/index.html` (1.04 kB), `index.css` (28.81 kB), `index.js` (976.02 kB) in 43.09s.

- **Source Code Verification**:
  - `functions/api/news.ts`:
    - Lines 71–101: `deduplicateNews` implements 2-char Bigram Jaccard similarity ($J > 0.6$).
    - Lines 346–364: Deduplication is called on `rawItems` **before** `processed.sort((a, b) => b.relevanceScore - a.relevanceScore || ...)`.
    - Lines 322–345: Zero-config fallback sources (`WallStreetCN`, `EastMoney`, `CNBC`) triggered concurrently alongside optional API key sources (`SerpAPI`, `Tavily`, `Bocha`).
  - `functions/api/social-sentiment.ts`:
    - Lines 25–26:
      ```ts
      const BULLISH_WORDS = [/bullish/i, /call/i, /moon/i, /buy/i, /long/i, /surging/i, /beat/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/, /利好/];
      const BEARISH_WORDS = [/bearish/i, /put/i, /crash/i, /sell/i, /short/i, /dump/i, /miss/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/, /利空/];
      ```
      English regex patterns `/call/i`, `/put/i`, `/long/i`, `/short/i`, `/miss/i` lack `\b` word boundary anchors.
    - Line 163: `return new RegExp(symbol, 'i').test(text);` constructs a dynamic RegExp directly from the unescaped `symbol` query param.
    - Line 245: `volumeChangeYoY: 28.4` hardcodes a constant value of `28.4` for all requests.

---

## 2. Logic Chain

1. **Sentiment Accuracy Assessment**:
   - In `functions/api/social-sentiment.ts`, `BULLISH_WORDS` and `BEARISH_WORDS` are evaluated against post texts using `.test(text)`.
   - Because English words like `/put/i`, `/miss/i`, `/short/i`, `/long/i`, `/call/i` do not use word boundaries `\b`:
     - Unrelated English words such as `"computer"`, `"output"`, `"mission"`, `"shortage"`, `"along"` trigger regex matches.
     - Texts containing neutral technology terms ("computer output", "mission critical", "chip shortage") receive spurious bearish hits (`bearHits++`), lowering the sentiment score (`sentimentScore`) and skewing sentiment ratings towards Bearish.
   - Therefore, sentiment score calculation is flawed for standard financial and tech post contents.

2. **Deduplication Quality Assessment**:
   - In `functions/api/news.ts`, `rawItems` receives items in arrival order from `[serpapi, tavily, bocha, wallstreetcn, eastmoney, cnbc]`.
   - `deduplicateNews(rawItems)` keeps the *first* item encountered for any cluster with Bigram Jaccard similarity > 0.6.
   - Sorting by `relevanceScore` occurs *after* deduplication.
   - If an earlier fallback source item (e.g. WallStreetCN brief flash text) is evaluated before a higher-scoring AI search result (e.g. Tavily full article), the richer AI search result is dropped as a duplicate.
   - Therefore, news quality is degraded due to pre-deduplication ordering.

3. **Query Escaping & Safety Assessment**:
   - In `functions/api/social-sentiment.ts:163`, `new RegExp(symbol, 'i')` compiles user-supplied `symbol` parameters.
   - Tickers like `BRK.A` or `(AAPL)` contain regex special characters.
   - Unescaped `.` matches any character; unescaped brackets or parentheses trigger `SyntaxError`, causing community filtering to return an empty array `[]`.

4. **Verdict Determination**:
   - Because multiple correctness and algorithmic flaws exist in the core sentiment and news functions, the appropriate verdict is **REQUEST_CHANGES**.

---

## 3. Caveats

- **External Live API Keys**: Live API keys (`SERPAPI_API_KEY`, `TAVILY_API_KEY`, `BOCHA_API_KEY`, `X_BEARER_TOKEN`) were not configured during local automated testing. Evaluation focused on zero-config fallback paths, edge function structure, logic, and formula correctness.
- **D1 Database Persistence**: D1 persistence for news events is managed in cron-worker and `events.ts`. The endpoints `news.ts` and `social-sentiment.ts` operate as stateless live aggregation APIs.

---

## 4. Conclusion

The code implementations in `functions/api/news.ts` and `functions/api/social-sentiment.ts` achieve broad multi-source fallback capability and pass `npm run build`. However, critical defects in sentiment keyword word boundaries, news deduplication sorting order, and ticker query regex escaping prevent approval.

**Verdict**: **REQUEST_CHANGES**

---

## 5. Verification Method

To verify the findings and fix effectiveness:

1. **Verify Word Boundary Sentiment Bug**:
   Run node command:
   ```bash
   node --input-type=module -e "
   const text = 'The computer chip output reached a new record';
   const BEARISH_WORDS = [/bearish/i, /put/i, /crash/i, /sell/i, /short/i, /dump/i, /miss/i];
   console.log('Hits:', BEARISH_WORDS.filter(w => w.test(text)));
   "
   ```
   - **Invalidation condition**: Returns `[/put/i]` matching `"computer"` and `"output"`.

2. **Verify News Sorting Before Deduplication**:
   Inspect `functions/api/news.ts`:
   - Confirm `rawItems.sort(...)` is executed before `deduplicateNews(rawItems)`.

3. **Verify Build Stability**:
   Run `npm run build` in root workspace and verify 0 build errors.
