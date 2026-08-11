## 2026-08-11T02:02:15Z
You are m1_worker_2 working in e:/aicode/qoder/finance/.agents/m1_worker_2/.
Read ORIGINAL_REQUEST.md at e:/aicode/qoder/finance/ORIGINAL_REQUEST.md and PROJECT.md at e:/aicode/qoder/finance/.agents/orchestrator/PROJECT.md.
Read GATE_STATUS.md at e:/aicode/qoder/finance/.agents/orchestrator/GATE_STATUS.md.
Read the review and challenge reports at:
- e:/aicode/qoder/finance/.agents/m1_reviewer_1/review.md
- e:/aicode/qoder/finance/.agents/m1_reviewer_2/review.md
- e:/aicode/qoder/finance/.agents/m1_challenger_1/challenge.md
- e:/aicode/qoder/finance/.agents/m1_challenger_2/challenge.md

MANDATORY INTEGRITY WARNING:
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.

Scope: Remediate all issues found during M1 Gate Check.
Tasks:
1. `src/utils/ticker.js`:
   - Fix `parseTicker()` regex collision by checking Yahoo suffix formats (.SS, .SZ, .HK, .T, .KS, .TW, .BJ) BEFORE general secid checks.
   - Constrain secid regex to valid market prefixes: `/^(1|0|100|105|106|107|116|128)\.[A-Za-z0-9]+$/`.
   - Support `100.` global index secids (100.N225, 100.HSI, 100.NDX) and Yahoo caret symbols (^N225, ^HSI, ^NDX).
   - Support bare 4-digit codes (0700, 9984, 2330) and prefixed dotted formats (US.AAPL).
   - Sanitize trimmed input and return null / fallback for empty or whitespace strings.
2. `functions/api/social-sentiment.ts`:
   - Add `\b` word boundaries to all English sentiment keyword regexes (/\bput\b/i, /\bcall\b/i, /\blong\b/i, etc.) to prevent false substring matches (computer, output, prolonged).
   - Escape dynamic ticker symbols when constructing RegExp.
   - Replace static `volumeChangeYoY: 28.4` with dynamic/calculated value.
3. `functions/api/news.ts`:
   - Sort raw news by relevance score & pubDate BEFORE calling `deduplicateNews()`.
   - Safely handle empty titles in `getBigrams()`.
4. `functions/api/quote.ts` & `functions/api/kline.ts`:
   - Run `parseTicker()` on query parameters (`secid`, `secids`, `code`) to normalize tickers before querying upstream.
5. Run `.agents/m1_challenger_1/verify_ticker.js` and `tests/verify_m1_api.js` (or node verification) and `npm run build` to confirm fixes pass cleanly.

Report changes in e:/aicode/qoder/finance/.agents/m1_worker_2/changes.md and handoff.md. Report back via send_message when done.
