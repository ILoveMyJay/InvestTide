# Test & Challenge Report: Event Promoter Logic (`cron-worker/src/promoter.ts`)

**Verdict**: REQUEST_CHANGES

---

## 1. Observation

Empirical tests were created and executed via `test_promoter_runner.ts` and `test_promoter_stress.ts` against `cron-worker/src/promoter.ts`.

### Direct Code Observations
1. **`cron-worker/src/promoter.ts` Line 32-33**:
   ```ts
   const PROMOTER_KEYWORDS = [/并购/, /重组/, /政策/, /美联储决议/, /FOMC/, /利率决议/];
   const CALENDAR_KEYWORDS = [/美联储/, /FOMC/, /议息/, /PCE/, /CPI/, /非农/, /财报/, /IPO/, /申购/, /决议/];
   ```
   - English regex patterns (`/FOMC/`, `/PCE/`, `/CPI/`, `/IPO/`) lack the case-insensitive flag `/i`.

2. **`cron-worker/src/promoter.ts` Line 119**:
   ```ts
   const stockRegex = /([0-9]{6}\.(?:SS|SZ)|[A-Z]{2,5})/g;
   ```
   - The regex matches 6-digit A-share tickers with `.SS` or `.SZ`, but omits `.SH` (Shanghai Exchange alternate suffix).

3. **`cron-worker/src/promoter.ts` Line 181-193**:
   - Priority sequence in `transformToEventItem`: `ma` (matches `/并购|重组|收购/i`) is evaluated before `capex` (matches `/CapEx|算力|芯片/i`).

### Verbatim Empirical Test Results
- **Case Sensitivity Test**:
  - `isPromotedEvent` for `"fomc"` (score 50): `false`
  - `isPromotedEvent` for `"FOMC"` (score 50): `true`
  - `isCalendarEvent` for `"pce"`: `false`
  - `isCalendarEvent` for `"PCE"`: `true`
- **Stock Ticker Parsing Test**:
  - Input: `"600519.SH 贵州茅台发布财报"` => `relatedStocks`: `["SH"]` (Incorrect ticker code extracted)
  - Input: `"600519.SS 贵州茅台发布财报"` => `relatedStocks`: `["600519.SS"]` (Correct)
- **Keyword Promotion Test**:
  - Title: `"美联储加息25个基点"` (score 50) => `isPromotedEvent`: `false` (Failed to promote because `PROMOTER_KEYWORDS` strictly matches `/美联储决议/`).
  - Title: `"美联储决议维持利率不变"` (score 50) => `isPromotedEvent`: `true`.
- **D1 Batch Persistence Test**:
  - 60 promoted events (180 total SQL statements) resulted in 4 batches of statement sizes `[50, 50, 50, 30]`, correctly obeying Cloudflare D1 batching limits.

---

## 2. Logic Chain

1. **Observation 1 (Case Sensitivity)**: `PROMOTER_KEYWORDS` contains `/FOMC/` and `CALENDAR_KEYWORDS` contains `/PCE/`, `/CPI/`, `/IPO/` without `/i`.
   - **Reasoning**: English news articles fetched from CNBC / MarketWatch may format titles or contents with mixed or lowercase characters (e.g., `"fomc policy decision"` or `"pce price index"`).
   - **Deduction**: Lowercase keywords fail matching, causing high-importance English news under score 80 to be missed for promotion or calendar tagging.

2. **Observation 2 (Stock Regex `.SH`)**: `stockRegex` is `/([0-9]{6}\.(?:SS|SZ)|[A-Z]{2,5})/g`.
   - **Reasoning**: When text contains `"600519.SH"`, the first regex alternative `[0-9]{6}\.(?:SS|SZ)` fails. The second alternative `[A-Z]{2,5}` then matches the trailing `"SH"` string.
   - **Deduction**: Instead of returning `'600519.SH'` or `'600519.SS'`, `relatedStocks` receives `['SH']`, storing invalid stock ticker codes in the D1 `events` table.

3. **Observation 3 (Fed Keyword Scope)**: `PROMOTER_KEYWORDS` specifies `/美联储决议/`.
   - **Reasoning**: Major macro headlines frequently phrase Fed actions as `"美联储加息..."` or `"美联储降息..."` without using the exact compound word `"决议"`.
   - **Deduction**: Key macroeconomic announcements regarding Fed interest rate changes with scores between 50-79 are not promoted.

---

## 3. Caveats

- Date formatting testing in Node (`parseDateTime`) reflects system local timezone for `getHours()` (e.g. UTC+8 in test environment vs UTC+0 in Cloudflare Worker environment). The date component `dateStr` (`YYYY-MM-DD`) is stable, but `timeStr` shifts according to runtime timezone.
- D1 DB tests used a mock execution harness since local wrangler D1 environment requires binding configuration.

---

## 4. Conclusion

**Verdict: REQUEST_CHANGES**

`cron-worker/src/promoter.ts` successfully satisfies core threshold promotion (`relevanceScore >= 80`), JSON serialization for array fields (`related_stocks`, `benefited_sectors`), and D1 batching chunk limits. However, empirical testing identified 3 defects that require remediation:

1. **Fix English Case Sensitivity**: Add `/i` flag to English keyword regexes in `PROMOTER_KEYWORDS` and `CALENDAR_KEYWORDS` (e.g. `/FOMC/i`, `/PCE/i`, `/CPI/i`, `/IPO/i`).
2. **Fix Stock Ticker Extraction for `.SH`**: Update `stockRegex` in `extractRelatedStocks` to `/([0-9]{6}\.(?:SS|SZ|SH)|[A-Z]{2,5})/gi`.
3. **Broaden Fed Promotion Keywords**: Update `/美联储决议/` in `PROMOTER_KEYWORDS` to `/美联储(?:决议|加息|降息|议息)|FOMC/i` to capture major monetary policy moves.

---

## 5. Verification Method

To verify the defects and subsequent fixes:

1. Run the empirical test runner:
   ```bash
   npx tsx e:\aicode\qoder\finance\.agents\teamwork_preview_challenger_r1_1\test_promoter_stress.ts
   ```
2. Inspect outputs for:
   - `Word: "fomc" | isPromoted: true` (Must be `true`)
   - `Text: "600519.SH 贵州茅台" => Extracted Stocks: ["600519.SH"]` (Must not be `["SH"]`)
   - `Title: "美联储加息25个基点" => isPromoted: true` (Must be `true`)
