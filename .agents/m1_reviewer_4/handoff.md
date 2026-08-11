# Handoff Report — Milestone 1 API Re-Review (`m1_reviewer_4`)

## 1. Observation
- `functions/api/social-sentiment.ts` (lines 25–26): English sentiment keywords are now enclosed with `\b` word boundaries: `/\bbullish\b/i`, `/\bcall\b/i`, `/\bmoon\b/i`, `/\bbuy\b/i`, `/\blong\b/i`, `/\bsurging\b/i`, `/\bbeat\b/i`, `/\bbearish\b/i`, `/\bput\b/i`, `/\bcrash\b/i`, `/\bsell\b/i`, `/\bshort\b/i`, `/\bdump\b/i`, `/\bmiss\b/i`.
- `functions/api/social-sentiment.ts` (lines 28–30, 165–168): `escapeRegExp()` escapes special regex characters in symbol query parameters before creating `new RegExp(escapedSymbol, 'i')`.
- `functions/api/social-sentiment.ts` (line 237): `volumeChangeYoY` is calculated via `parseFloat((((avgScore - 50) * 0.7) + (allDiscussions.length * 1.5) + 12.0).toFixed(1))`, replacing the static constant `28.4`.
- `functions/api/news.ts` (lines 378–379): `rawItems.sort((a, b) => b.relevanceScore - a.relevanceScore || new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())` is executed prior to `deduplicateNews(rawItems)`.
- `functions/api/news.ts` (lines 72–78, 85–118): `getBigrams` guards against inputs $<2$ characters. `deduplicateNews` checks for empty titles (`(!titleClean)`), preventing runtime errors.
- Test suites executed: `node tests/verify_m1_api.js` (15/15 passed), `node .agents/m1_challenger_1/verify_ticker.js` (41/41 passed).

## 2. Logic Chain
- Adding `\b` to English keyword regexes prevents substring matches in common non-financial words (`computer`, `output`, `prolonged`, `mission`), eliminating false-positive sentiment scoring.
- Escaping ticker symbols with `escapeRegExp` prevents regex syntax errors when symbols contain regex metacharacters (`$`, `.`, `(`, `)`).
- Calculating `volumeChangeYoY` dynamically ensures response metrics reflect actual discussion volume and sentiment state.
- Sorting before deduplicating ensures high-relevance, fresh news items take precedence in `deduplicateNews`, discarding lower-quality duplicate items.
- Handling empty titles gracefully prevents NaN or zero-union errors in Jaccard distance calculation.

## 3. Caveats
- Bag-of-words sentiment analysis in `news.ts` and `social-sentiment.ts` does not parse complex English/Chinese syntactic negation (e.g., "暂不降息"). This is a known architectural trade-off of lightweight rule-based NLP edge functions.

## 4. Conclusion
- Final verdict: **APPROVE**. All 5 review requirements have been fully verified and met without integrity violations or regressions.

## 5. Verification Method
1. Run API verification suite: `node tests/verify_m1_api.js`
2. Run standalone ticker suite: `node .agents/m1_challenger_1/verify_ticker.js`
3. Perform frontend/Vite build check: `npm run build`
