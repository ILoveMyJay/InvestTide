# Adversarial Challenge Report — Milestone 1 Ticker Resolver & Quote Fallback Engine

## Verdict: REJECT

## Challenge Summary

**Overall risk assessment**: **HIGH** (REJECT)

Empirical stress testing of `src/utils/ticker.js` using the standalone verification suite `.agents/m1_challenger_1/verify_ticker.js` uncovered **2 Critical Code Defects** and **2 Architectural Limitations** in ticker normalization and fallback quote resolution:

1. **[CRITICAL] Regex Collision Corrupts Yahoo Symbol Inputs**: Any Yahoo-formatted ticker starting with numbers (e.g. `600519.SS`, `0700.HK`, `7203.T`, `005930.KS`, `2330.TW`, `830000.BJ`) matches the EastMoney SecID regex `/^\d+\.[A-Za-z0-9]+$/` before reaching the Yahoo symbol parser. This completely corrupts the parsed output (e.g. `600519.SS` parses as `symbol: 'SS'`, `eastmoneySecId: '600519.SS'`, `yahooSymbol: 'SS.SS'`).
2. **[HIGH] Unhandled Whitespace Inputs Generate Corrupted Objects**: Passing a whitespace string like `'   '` bypasses null checks and generates corrupted internal state (`prefixedSymbol: 'sh'`, `eastmoneySecId: '1.'`, `yahooSymbol: '.SS'`).
3. **[MEDIUM] Heuristic Ambiguity for Bare Numeric Tickers**: Bare 4-digit codes (`7203`, `2330`) default to Shanghai A-shares (`1.7203`, `7203.SS`), bare 6-digit codes starting with 00 (`005930`) default to Shenzhen A-shares (`0.005930`, `005930.SZ`), and bare `000001` matches `INDEX_MAP` (Shanghai Composite Index) instead of Ping An Bank.
4. **[LOW] Hardcoded US ETF Detection List**: US ETF detection relies on a fixed set of 12 tickers (`POPULAR_ETFS`), missing common ETFs such as `ARKK`, `TQQQ`, `SOXL`, `XLE` unless explicitly prefixed with `etf`.

---

## Detailed Challenges

### 1. [Critical] EastMoney SecID Regex Over-Match Intercepts and Corrupts Yahoo Symbol Inputs

- **Assumption challenged**: Assumed that `/^\d+\.[A-Za-z0-9]+$/` uniquely identifies EastMoney SecIDs (e.g., `1.600519`, `116.00700`, `105.AAPL`).
- **Attack scenario**: User passes standard Yahoo Finance ticker formats such as `600519.SS`, `0700.HK`, `7203.T`, `005930.KS`, `2330.TW`, `000001.SZ`, or `830000.BJ`.
  - Step 1: `parseTicker('600519.SS')` runs.
  - Step 2: Line 56 regex `/^\d+\.[A-Za-z0-9]+$/` checks `'600519.SS'`. `600519` is `\d+`, followed by `.`, followed by `SS` (`[A-Za-z0-9]+`). The match returns `true`.
  - Step 3: `clean.split('.')` sets `secPrefix = '600519'` and `sym = 'SS'`.
  - Step 4: Because `secPrefix` (`600519`) is not in `['1', '0', '116', '105', '106', '107', '128']`, it falls back to `market = 'SH'`, `yahooSuffix = '.SS'`.
  - Step 5: Output returned: `{ symbol: 'SS', prefixedSymbol: 'shSS', eastmoneySecId: '600519.SS', yahooSymbol: 'SS.SS' }`.
- **Blast radius**: Any frontend component or API route querying stock prices using Yahoo symbol format (e.g. `600519.SS`, `0700.HK`, `7203.T`, `005930.KS`, `2330.TW`) will receive garbage SecIDs (`600519.SS`) and invalid Yahoo tickers (`SS.SS`), resulting in API call failures and quote fetch collapse.
- **Mitigation**:
  1. Move Yahoo Suffix parsing (Section 3) BEFORE EastMoney SecID parsing (Section 2) in `src/utils/ticker.js`.
  2. Tighten SecID prefix matching in Section 2 to strictly check valid EastMoney market numbers (`/^(1|0|100|105|106|107|116|128)\.[A-Za-z0-9]+$/`).

### 2. [High] Whitespace Inputs Bypass Validation and Leak Invalid Tickers

- **Assumption challenged**: Assumed `const clean = input.trim()` combined with `if (!input || typeof input !== 'string')` handles all falsy/empty string inputs safely.
- **Attack scenario**: `parseTicker('   ')` is called. `typeof '   '` is `'string'`, so the initial guard is bypassed. `clean` becomes `''`. After all section checks fail on `''`, execution reaches the fallback return at line 214:
  `prefixedSymbol: 'sh' + ''` -> `'sh'`
  `eastmoneySecId: '1.' + ''` -> `'1.'`
  `yahooSymbol: '' + '.SS'` -> `'.SS'`
- **Blast radius**: Invalid API requests containing `secids=1.` or `symbols=.SS` will be sent to EastMoney / Yahoo Finance Edge functions.
- **Mitigation**: Update input validation to check `if (!clean)` immediately after `const clean = input?.trim() || ''` and return the empty default object.

### 3. [Medium] Unprefixed Numeric Ticker Ambiguity & Collisions

- **Assumption challenged**: Assumed 4-digit and 6-digit numeric tickers can be deterministically assigned to a market without market prefixes.
- **Scenarios**:
  - `000001`: `INDEX_MAP['000001']` intercepts raw `'000001'` as Shanghai Composite Index (`1.000001`). To query Ping An Bank (Shenzhen `0.000001`), caller must specify `sz000001` or `0.000001` or `000001.SZ`.
  - `7203` (Toyota, JP) & `2330` (TSMC, TW): 4-digit pure numbers fail the `\d{5,6}` regex check in Section 5 and fall back to Shanghai A-share (`1.7203`, `7203.SS`). Callers must supply `jp7203`/`7203.T` or `tw2330`/`2330.TW`.
  - `005930` (Samsung, KR): Bare 6-digit numbers starting with `00` default to Shenzhen A-shares (`0.005930`, `005930.SZ`). Caller must supply `kr005930` or `005930.KS`.
- **Blast radius**: Silent market misattribution if user inputs bare numbers for international stocks.
- **Mitigation**: Document required prefixes (`sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`) in user-facing search docs.

### 4. [Low] US ETF Classification Bound to Hardcoded 12-Item Set

- **Assumption challenged**: `POPULAR_ETFS` set covers all US ETF requests.
- **Attack scenario**: User passes `ARKK`, `TQQQ`, `SOXL`, `XLE`. `isEtf` is returned as `false`.
- **Mitigation**: Expand `POPULAR_ETFS` list or document `etf` prefix override (e.g. `etfARKK`).

---

## Empirical Stress Test Results

Executed via: `node .agents/m1_challenger_1/verify_ticker.js`

| Category | Input | Expected Output Summary | Actual Output Summary | Result |
|---|---|---|---|---|
| A-Share | `600519` | `market: SH, secid: 1.600519, yahoo: 600519.SS` | Same | **PASS** |
| A-Share | `sh600519` | `market: SH, secid: 1.600519, yahoo: 600519.SS` | Same | **PASS** |
| A-Share | `1.600519` | `market: SH, secid: 1.600519, yahoo: 600519.SS` | Same | **PASS** |
| A-Share (Yahoo) | `600519.SS` | `market: SH, secid: 1.600519, yahoo: 600519.SS` | `secid: 600519.SS, yahoo: SS.SS` | ❌ **FAIL** |
| Index | `000001` | `market: SH, secid: 1.000001, yahoo: 000001.SS` | Same | **PASS** |
| A-Share (SZ) | `sz000001` | `market: SZ, secid: 0.000001, yahoo: 000001.SZ` | Same | **PASS** |
| A-Share (SZ Yahoo) | `000001.SZ` | `market: SZ, secid: 0.000001, yahoo: 000001.SZ` | `secid: 000001.SZ, yahoo: SZ.SS` | ❌ **FAIL** |
| A-Share (BJ) | `830000` | `market: BJ, secid: 0.830000, yahoo: 830000.BJ` | Same | **PASS** |
| A-Share (BJ Yahoo) | `830000.BJ` | `market: BJ, secid: 0.830000, yahoo: 830000.BJ` | `secid: 830000.BJ, yahoo: BJ.SS` | ❌ **FAIL** |
| HK | `00700` | `market: HK, secid: 116.00700, yahoo: 0700.HK` | Same | **PASS** |
| HK | `hk00700` | `market: HK, secid: 116.00700, yahoo: 0700.HK` | Same | **PASS** |
| HK (Yahoo) | `0700.HK` | `market: HK, secid: 116.00700, yahoo: 0700.HK` | `secid: 0700.HK, yahoo: HK.SS` | ❌ **FAIL** |
| US | `AAPL` | `market: US, secid: 105.AAPL, yahoo: AAPL` | Same | **PASS** |
| US | `usAAPL` | `market: US, secid: 105.AAPL, yahoo: AAPL` | Same | **PASS** |
| US | `NVDA` | `market: US, secid: 105.NVDA, yahoo: NVDA` | Same | **PASS** |
| JP | `jp7203` | `market: JP, secid: 105.7203, yahoo: 7203.T` | Same | **PASS** |
| JP (Yahoo) | `7203.T` | `market: JP, secid: 105.7203, yahoo: 7203.T` | `secid: 7203.T, yahoo: T.SS` | ❌ **FAIL** |
| KR | `kr005930` | `market: KR, secid: 107.005930, yahoo: 005930.KS` | Same | **PASS** |
| KR (Yahoo) | `005930.KS` | `market: KR, secid: 107.005930, yahoo: 005930.KS` | `secid: 005930.KS, yahoo: KS.SS` | ❌ **FAIL** |
| TW | `tw2330` | `market: TW, secid: 128.2330, yahoo: 2330.TW` | Same | **PASS** |
| TW (Yahoo) | `2330.TW` | `market: TW, secid: 128.2330, yahoo: 2330.TW` | `secid: 2330.TW, yahoo: TW.SS` | ❌ **FAIL** |
| ETF | `510300` | `market: SH, secid: 1.510300, isEtf: true` | Same | **PASS** |
| ETF | `QQQ` | `market: US, secid: 105.QQQ, isEtf: true` | Same | **PASS** |
| ETF | `SPY` | `market: US, secid: 105.SPY, isEtf: true` | Same | **PASS** |
| Edge | `""` | Empty default object | Same | **PASS** |
| Edge | `"   "` | Empty default object | `prefixed: sh, secid: 1., yahoo: .SS` | ❌ **FAIL** |
| Edge | `null` / `undefined` | Empty default object | Same | **PASS** |
| Edge | `aapl` | `market: US, secid: 105.AAPL` | Same | **PASS** |

**Summary Stats**: 33 Passed / 8 Failed (Total 41 tests)

---

## Unchallenged Areas

- `functions/api/quote.ts` `convertSecidToYahooSymbol`: SecID-to-Yahoo conversion logic inside `quote.ts` functions correctly when passed valid SecIDs.
- `src/services/eastmoney.js`: Index, K-line, and Fund Flow parsers operate properly on structured EastMoney API JSON schemas.
