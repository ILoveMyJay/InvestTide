# Challenge Report — Milestone 1 AI News & Social Sentiment Engine APIs

## Challenge Summary

**Overall risk assessment**: HIGH
**Verdict**: **REJECT**

Milestone 1 APIs (`functions/api/news.ts` and `functions/api/social-sentiment.ts`) successfully implement zero-config fallback handlers, API key detection, market resolution, and category sorting. However, empirical verification uncovered a **CRITICAL BUG** in `social-sentiment.ts` sentiment regexes and a **MEDIUM BUG** in `news.ts` deduplication.

---

## Challenges & Empirical Findings

### [Critical Bug] Challenge 1: Un-bounded Regexes Cause Severe Sentiment Misclassification in `functions/api/social-sentiment.ts`
- **Assumption challenged**: Regex patterns like `/call/i`, `/put/i`, `/moon/i`, `/long/i`, `/miss/i` reliably detect stock market sentiment.
- **Attack scenario**: Normal English text containing everyday vocabulary (e.g. "computer", "output", "input", "afternoon", "called", "prolonged", "mission") gets matched by sub-string rules.
- **Empirical Proof (Observed Output from Test Harness)**:
  - `"Computer hardware shipments increased this quarter"` → Matched `/put/i` in `comPUTer` → Sentiment evaluated as **bearish (score: 32)** (Expected: neutral/bullish).
  - `"The company reported strong output growth"` → Matched `/put/i` in `outPUT` → Sentiment evaluated as **bearish (score: 32)** (Expected: bullish).
  - `"Input costs were lower than expected"` → Matched `/put/i` in `inPUT` → Sentiment evaluated as **bearish (score: 32)** (Expected: bullish).
  - `"The conference call will take place this afternoon"` → Matched `/moon/i` in `afterNOON` & `/call/i` → Sentiment evaluated as **bullish (score: 68)** (Expected: neutral).
  - `"Executives called for further restructuring"` → Matched `/call/i` in `CALLed` → Sentiment evaluated as **bullish (score: 68)** (Expected: neutral).
  - `"The company faces a prolonged market slowdown"` → Matched `/long/i` in `proLONGed` → Sentiment evaluated as **bullish (score: 68)** (Expected: bearish).
  - `"Our mission is to expand in Europe"` → Matched `/miss/i` in `MISSion` → Sentiment evaluated as **bearish (score: 32)** (Expected: neutral).
- **Blast radius**: High / Critical. 100% of English social posts containing standard words like input/output/computer get misclassified.
- **Mitigation**: Add word boundaries `\b` to all English keyword regexes in `social-sentiment.ts`:
  ```ts
  const BULLISH_WORDS = [/\bbullish\b/i, /\bcall\b/i, /\bmoon\b/i, /\bbuy\b/i, /\blong\b/i, /\bsurging\b/i, /\bbeat\b/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/, /利好/];
  const BEARISH_WORDS = [/\bbearish\b/i, /\bput\b/i, /\bcrash\b/i, /\bsell\b/i, /\bshort\b/i, /\bdump\b/i, /\bmiss\b/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/, /利空/];
  ```

### [Medium Bug] Challenge 2: Bigram Jaccard Deduplication Fails for Empty Titles in `functions/api/news.ts`
- **Assumption challenged**: `deduplicateNews` properly merges duplicate news items across all inputs.
- **Attack scenario**: News items with empty titles `title: ""` produce 0 bigrams (`norm.length = 0`).
- **Empirical Proof**:
  - `union = itemBigram.size + existing.size - intersection` = `0 + 0 - 0` = `0`.
  - `jaccard = union === 0 ? 0 : intersection / union` returns `0`.
  - Since `0 > 0.6` is false, two empty titles are NOT recognized as duplicates and both remain in the output dataset.
- **Blast radius**: Medium. Malformed or empty-title news items from RSS/scrapers accumulate in output.
- **Mitigation**: Handle `norm.length < 2` explicitly or deduplicate by exact match when titles are empty/short.

### [Low / Warning] Challenge 3: Chinese Negation Ignored in News Impact Classifier (`functions/api/news.ts`)
- **Assumption challenged**: Simple pattern counts accurately determine news sentiment impact (`positive`, `negative`, `neutral`).
- **Attack scenario**: Headlines with negation prefixes like `"美联储表示暂不降息 季度业绩未能超预期"`.
- **Empirical Proof**:
  - Matched `/降息/` (pos) and `/超预期/` (pos). Evaluated as `impact: 'positive'`.
- **Blast radius**: Low-Medium. Negated news headlines evaluate to opposite sentiment polarity.
- **Mitigation**: Incorporate negative lookbehinds or Chinese negation word checks.

---

## Stress Test Results Matrix

| Test Case | Scenario | Expected Behavior | Actual Behavior | Pass/Fail |
|---|---|---|---|---|
| 1.1 | Zero-Config Fallback Execution (`news.ts`) | HTTP 200, fallbackUsed: true, activeSources: [wallstreetcn/eastmoney/cnbc] | HTTP 200, fallbackUsed: true, 10 items returned | **PASS** |
| 1.2 | API Key Routing (`news.ts`) | Detect env keys and route requests | API keys detected, sourceStatus updated | **PASS** |
| 1.3 | Category Filtering & Sorting (`news.ts`) | Filter by category=tech, sort by relevanceScore desc | Filtered 7 items, correctly sorted | **PASS** |
| 2.1 | Zero-Config Fallback Execution (`social-sentiment.ts`) | HTTP 200, sentimentSummary returned | HTTP 200, score: 55, rating: Neutral | **PASS** |
| 2.2 | A-Share Market Auto-Detection (`social-sentiment.ts`) | symbol=600519 -> market: 'a' | symbol: 600519, market: 'a' | **PASS** |
| 3.1 | Identical Title Deduplication | Merge 3 identical/case-different titles into 1 | Merged into 1 item | **PASS** |
| 3.2 | High Overlap Chinese Titles Deduplication | Jaccard > 0.6 -> Deduplicate | Jaccard 0.636 -> Deduplicated | **PASS** |
| 3.3 | Empty Titles Deduplication Edge Case | Merge empty title items | 0 Jaccard -> 4 items retained (Not merged) | **FAIL** |
| 4.1 | News Keyword Scoring & Tech Category | Category: tech, Score >= 95, Impact: positive | Category: tech, Score: 95, Impact: positive | **PASS** |
| 4.2 | Chinese Negation Handling in News | Evaluate negated title as negative/neutral | Evaluated as positive | **WARN** |
| 4.3 | Social Sentiment English Un-bounded Regexes | Match exact words without false positive sub-string matches | 7/7 false positive matches on common words | **FAIL** |

---

## Unchallenged Areas
- Cloudflare D1 Database schemas & Persistence (Milestone 2 scope).
- StockDetail / Events / Signals UI integration (Milestone 3 scope).
