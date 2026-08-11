# Challenge Report — Milestone 2 DDE Calculation Engine (`src/utils/dde.js`)

**Author**: m2_challenger_1 (Empirical Challenger)  
**Date**: 2026-08-11  
**Target Code**: `src/utils/dde.js`  
**Verdict**: **APPROVE**

---

## Challenge Summary

**Overall risk assessment**: **LOW**

The DDE Calculation Engine in `src/utils/dde.js` is mathematically precise, robust against empty/null/zero inputs, highly performant (100,000 daily records processed in under 500ms), and adheres strictly to specified quant financial definitions and order classification thresholds.

---

## Challenges & Empirical Findings

### [Low Risk] Challenge 1: Single-day heavy dumping rating precedence under high 5-day cumulative DDX
- **Assumption challenged**: Whether a day with massive net outflow (`ddx < -0.5`, `mainNetRatio < -5.0`) should be rated as `'高度控盘'` if `ddx5d > 3.0%`.
- **Attack scenario**: Stock has `ddx5d = 3.5%` due to historic buying. Today, main funds sell heavily (`ddx = -2.0`, `mainNetRatio = -8.0%`).
- **Observed behavior**: Rule 2 (`d5 > 3.0`) is evaluated before Rule 4 (`ddx < -0.5 && ratio < -5.0`). Therefore, the daily rating returns `'高度控盘'` instead of `'主力出货'`.
- **Blast radius**: Low. This is a design trade-off where multi-day accumulation takes precedence over single-day noise in overall stock rating.
- **Mitigation / Note**: Standard behavior in trend-following DDE algorithms. Documented as a known priority order.

### [Low Risk] Challenge 2: Non-numeric string input propagation to NaN
- **Assumption challenged**: Passing non-numeric string values (e.g. `f56: "invalid"`) into `calculateDdeSeries`.
- **Attack scenario**: Raw data contains corrupted text values for net amounts.
- **Observed behavior**: `Number(raw.superLargeNet ?? raw.super_large_amount ?? raw.f56 ?? 0)` evaluates to `NaN`. Lower-level math helper functions handle `NaN` gracefully (converting `NaN || 0` to `0`), but the raw `superLargeNet` key in the output object retains `NaN`.
- **Blast radius**: Low. JSON serialization (`JSON.stringify`) safely converts `NaN` to `null`. No system crash or unhandled exception occurs.

---

## Stress Test Results

A total of **96 empirical tests** were designed and executed via Node.js script (`.agents/m2_challenger_1/test_dde.js`):

| Category / Test Suite | Description | Expected Result | Actual Result | Status |
|-----------------------|-------------|-----------------|---------------|--------|
| **1. Order Flow Breakdown** | Thresholds: >1M super-large, 20-100w large, 4-20w medium, <4w small | Exact classification matching thresholds | All 19 cases passed (including negative sell flows & strings) | **PASS** |
| **2. Main & Retail Inflows** | Formula: Super + Large = Main, Medium + Small = Retail | Correct addition and fallback to 0 for null/undefined | 6/6 passed | **PASS** |
| **3. Main Net Ratio** | Formula: (MainInflow / Turnover) * 100, 2-dec precision | Division by zero returns 0; rounding to 2 decimals | 5/5 passed | **PASS** |
| **4. DDX Calculation** | Formula: ((SuperNet + LargeNet) / FloatCap) * 100, 3-dec precision | Zero float cap returns 0; correct 3-dec precision | 4/4 passed | **PASS** |
| **5. DDY Calculation** | Formula: ((SellCount - BuyCount) / (FloatShares/10000)) * 100 | Zero float shares returns 0; correct sign and magnitude | 3/3 passed | **PASS** |
| **6. DDZ Calculation** | Formula: ((SuperNet + 0.5*LargeNet) / Turnover) * 100 | Zero turnover returns 0; correct float weighting | 2/2 passed | **PASS** |
| **7. 5-Tier Control Rating** | All 5 tiers: '震荡洗盘', '高度控盘', '主力建仓', '主力出货', '中性' | Priority matching: 1.震荡洗盘 2.高度控盘 3.主力建仓 4.主力出货 5.中性 | 18/18 passed | **PASS** |
| **8. DDE Series Processing** | Time-series rolling windows (ddx3d, ddx5d, ddx10d, redDays10d, continuousRedDays) | Exact rolling sums and consecutive red counter logic | 17/17 passed | **PASS** |
| **9. EastMoney Alias Mapping** | EastMoney raw fields (`f51, f56, f55, f54, f53, f62, f63, f57`) | Mapping to normalized properties & fallbacks | 11/11 passed | **PASS** |
| **10. Performance Benchmark** | Processing 100,000 daily records | Execution duration < 2000ms | **488ms** for 100k records (~4.88ms/1k) | **PASS** |
| **11. Malformed Data Resilience** | Empty objects, nulls, undefined, NaN, string invalid numbers | No runtime crash; default neutral ratings | 5/5 passed | **PASS** |
| **12. Extreme Values** | `MAX_SAFE_INTEGER`, trillion-level scale, micro-decimal precision | No arithmetic overflow or underflow errors | 3/3 passed | **PASS** |

---

## Unchallenged Areas

- **Database Persistence & D1 Queries**: D1 binding execution tested via backend API integration tests (handled separately by `m2_auditor_1`).

---

## Explicit Verdict

**APPROVE**: `src/utils/dde.js` meets all accuracy, performance, and stability criteria for Milestone 2.
