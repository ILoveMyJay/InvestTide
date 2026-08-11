## 2026-08-07T05:25:05Z

# Task Assignment: Worker R1 Iteration 2 - Refinements & Bug Fixes

## Objective
Fix the 3 defects in `cron-worker/src/promoter.ts` reported by `challenger_r1_1`.

## Relevant Context & Files
- Original Request: `e:\aicode\qoder\finance\.agents\ORIGINAL_REQUEST.md`
- Challenger 1 Findings: `e:\aicode\qoder\finance\.agents\teamwork_preview_challenger_r1_1\handoff.md`
- Target Code: `cron-worker/src/promoter.ts`

## Specific Fix Requirements in `cron-worker/src/promoter.ts`
1. **Case-Insensitive English Keywords**:
   - Add `/i` flag to all English keyword regexes in `PROMOTER_KEYWORDS` and `CALENDAR_KEYWORDS` (e.g., `/FOMC/i`, `/PCE/i`, `/CPI/i`, `/IPO/i`).
2. **Support `.SH` A-share Stock Code Suffix**:
   - Update `extractRelatedStocks` stock regex to recognize `.SH` alongside `.SS` and `.SZ` (e.g., `/(?:[A-Z]{1,5}|[0-9]{6}\.(?:SS|SZ|SH))/g`).
3. **Broader Fed Keyword Matching**:
   - Update Fed keyword in `PROMOTER_KEYWORDS` to `/美联储(?:决议|加息|降息|议息)?/` or `/美联储/` so headlines like `"美联储加息..."` or `"美联储降息..."` match even when `relevanceScore < 80`.
4. **Typecheck & Verification**:
   - Run `cd e:\aicode\qoder\finance\cron-worker && npx tsc --noEmit`.
   - Ensure 0 compilation errors.

## Integrity Warning
DO NOT CHEAT. All implementations must be genuine. DO NOT hardcode test results, create dummy/facade implementations, or circumvent the intended task. A teamwork_preview_auditor will independently verify your work. Integrity violations WILL be detected and your work WILL be rejected.
