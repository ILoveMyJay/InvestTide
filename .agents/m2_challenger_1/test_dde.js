import {
  classifyOrder,
  calculateMainFundInflow,
  calculateRetailFundInflow,
  calculateMainNetRatio,
  calculateDDX,
  calculateDDY,
  calculateDDZ,
  calculateControlRating,
  calculateDdeSeries
} from '../../src/utils/dde.js';

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message, detail = '') {
  if (condition) {
    passed++;
    console.log(`  [PASS] ${message}`);
  } else {
    failed++;
    const err = `  [FAIL] ${message}${detail ? ' -> ' + detail : ''}`;
    failures.push(err);
    console.error(err);
  }
}

function assertEqual(actual, expected, message) {
  assert(actual === expected, message, `Expected: ${expected}, Got: ${actual}`);
}

console.log('====================================================');
console.log('Empirical Verification of M2 DDE Calculation Engine');
console.log('====================================================\n');

// ----------------------------------------------------
// 1. Order Flow Classification (classifyOrder)
// ----------------------------------------------------
console.log('1. Testing classifyOrder...');
assertEqual(classifyOrder(1500000), 'super_large', '1.5M >= 1M -> super_large');
assertEqual(classifyOrder(1000000), 'super_large', '1.0M boundary -> super_large');
assertEqual(classifyOrder(999999), 'large', '999,999 -> large');
assertEqual(classifyOrder(500000), 'large', '500k -> large');
assertEqual(classifyOrder(200000), 'large', '200k boundary -> large');
assertEqual(classifyOrder(199999), 'medium', '199,999 -> medium');
assertEqual(classifyOrder(100000), 'medium', '100k -> medium');
assertEqual(classifyOrder(40000), 'medium', '40k boundary -> medium');
assertEqual(classifyOrder(39999), 'small', '39,999 -> small');
assertEqual(classifyOrder(5000), 'small', '5,000 -> small');
assertEqual(classifyOrder(0), 'small', '0 -> small');

// Negative amounts (Sell order flow)
assertEqual(classifyOrder(-1200000), 'super_large', '-1.2M sell order -> super_large');
assertEqual(classifyOrder(-300000), 'large', '-300k sell order -> large');
assertEqual(classifyOrder(-50000), 'medium', '-50k sell order -> medium');
assertEqual(classifyOrder(-10000), 'small', '-10k sell order -> small');

// Edge / Invalid values
assertEqual(classifyOrder(null), 'small', 'null -> small');
assertEqual(classifyOrder(undefined), 'small', 'undefined -> small');
assertEqual(classifyOrder(NaN), 'small', 'NaN -> small');
assertEqual(classifyOrder('1500000'), 'super_large', 'string "1500000" -> super_large');

// ----------------------------------------------------
// 2. Main & Retail Fund Inflow Calculations
// ----------------------------------------------------
console.log('\n2. Testing calculateMainFundInflow & calculateRetailFundInflow...');
assertEqual(calculateMainFundInflow(5000000, 3000000), 8000000, '5M + 3M main inflow = 8M');
assertEqual(calculateMainFundInflow(-2000000, -1000000), -3000000, '-2M + -1M main inflow = -3M');
assertEqual(calculateMainFundInflow(5000000, -2000000), 3000000, '5M - 2M main inflow = 3M');
assertEqual(calculateMainFundInflow(undefined, null), 0, 'undefined + null -> 0');

assertEqual(calculateRetailFundInflow(1000000, 500000), 1500000, '1M + 500k retail inflow = 1.5M');
assertEqual(calculateRetailFundInflow(-500000, -200000), -700000, '-500k + -200k retail inflow = -700k');

// ----------------------------------------------------
// 3. Main Net Ratio (calculateMainNetRatio)
// ----------------------------------------------------
console.log('\n3. Testing calculateMainNetRatio...');
assertEqual(calculateMainNetRatio(10000000, 100000000), 10, '10M / 100M turnover = 10%');
assertEqual(calculateMainNetRatio(-5000000, 100000000), -5, '-5M / 100M turnover = -5%');
assertEqual(calculateMainNetRatio(10000000, 0), 0, 'Zero turnover handling -> 0%');
assertEqual(calculateMainNetRatio(10000000, -100), 0, 'Negative turnover handling -> 0%');
assertEqual(calculateMainNetRatio(100, 300), 33.33, '100 / 300 turnover rounding -> 33.33%');

// ----------------------------------------------------
// 4. DDX Calculation (calculateDDX)
// ----------------------------------------------------
console.log('\n4. Testing calculateDDX...');
assertEqual(calculateDDX(3000000, 2000000, 100000000), 5, '(3M + 2M) / 100M float cap = 5.000%');
assertEqual(calculateDDX(-2000000, -1000000, 100000000), -3, '(-2M + -1M) / 100M float cap = -3.000%');
assertEqual(calculateDDX(5000000, 0, 0), 0, 'Zero float cap -> 0');
assertEqual(calculateDDX(123456, 654321, 100000000), 0.778, 'Rounding precision check');

// ----------------------------------------------------
// 5. DDY Calculation (calculateDDY)
// ----------------------------------------------------
console.log('\n5. Testing calculateDDY...');
assertEqual(calculateDDY(500, 200, 10000000), 30, '(500 - 200) / (10M / 10000) * 100 = 30.000%');
assertEqual(calculateDDY(200, 500, 10000000), -30, '(200 - 500) / (10M / 10000) * 100 = -30.000%');
assertEqual(calculateDDY(500, 200, 0), 0, 'Zero float shares -> 0');

// ----------------------------------------------------
// 6. DDZ Calculation (calculateDDZ)
// ----------------------------------------------------
console.log('\n6. Testing calculateDDZ...');
assertEqual(calculateDDZ(2000000, 4000000, 100000000), 4, '(2M + 0.5*4M) / 100M turnover = 4.000%');
assertEqual(calculateDDZ(2000000, 4000000, 0), 0, 'Zero turnover -> 0');

// ----------------------------------------------------
// 7. Control Rating (calculateControlRating - 5 Tiers)
// ----------------------------------------------------
console.log('\n7. Testing calculateControlRating 5-tier ratings...');

// Tier 1: 震荡洗盘 (ddx > 0 && changePct < -0.5)
assertEqual(
  calculateControlRating({ ddx: 0.6, changePct: -0.6 }),
  '震荡洗盘',
  'ddx > 0 && changePct < -0.5 -> 震荡洗盘'
);
assertEqual(
  calculateControlRating({ ddx: 0.6, changePct: -0.51 }),
  '震荡洗盘',
  'Boundary changePct = -0.51 -> 震荡洗盘'
);
assertEqual(
  calculateControlRating({ ddx: 0.6, mainNetRatio: 6.0, changePct: -0.5 }),
  '主力建仓',
  'Boundary changePct = -0.5 -> NOT 震荡洗盘 (triggers 主力建仓)'
);

// Tier 2: 高度控盘 ((continuousRedDays >= 3 && mainNetRatio > 10.0) || ddx5d > 3.0)
assertEqual(
  calculateControlRating({ ddx: 0.8, mainNetRatio: 10.1, continuousRedDays: 3, changePct: 1.0 }),
  '高度控盘',
  'redDays=3 & ratio=10.1 -> 高度控盘'
);
assertEqual(
  calculateControlRating({ ddx: 0.2, ddx5d: 3.1, changePct: 0.2 }),
  '高度控盘',
  'ddx5d = 3.1 -> 高度控盘'
);
assertEqual(
  calculateControlRating({ ddx: 0.8, mainNetRatio: 10.0, continuousRedDays: 3, changePct: 1.0 }),
  '主力建仓',
  'Boundary mainNetRatio = 10.0 (requires > 10.0) -> NOT 高度控盘, fallback to 主力建仓'
);
assertEqual(
  calculateControlRating({ ddx: 0.8, mainNetRatio: 12.0, continuousRedDays: 2, changePct: 1.0 }),
  '主力建仓',
  'Boundary redDays = 2 (requires >= 3) -> NOT 高度控盘, fallback to 主力建仓'
);
assertEqual(
  calculateControlRating({ ddx: 0.2, ddx5d: 3.0, changePct: 0.2 }),
  '中性',
  'Boundary ddx5d = 3.0 (requires > 3.0) -> NOT 高度控盘'
);

// Tier 3: 主力建仓 (ddx > 0.5 && mainNetRatio > 5.0 && changePct >= -0.5)
assertEqual(
  calculateControlRating({ ddx: 0.6, mainNetRatio: 5.1, changePct: 0.5 }),
  '主力建仓',
  'ddx=0.6, ratio=5.1, chg=0.5 -> 主力建仓'
);
assertEqual(
  calculateControlRating({ ddx: 0.5, mainNetRatio: 5.1, changePct: 0.5 }),
  '中性',
  'Boundary ddx = 0.5 (requires > 0.5) -> NOT 主力建仓'
);
assertEqual(
  calculateControlRating({ ddx: 0.6, mainNetRatio: 5.0, changePct: 0.5 }),
  '中性',
  'Boundary mainNetRatio = 5.0 (requires > 5.0) -> NOT 主力建仓'
);

// Tier 4: 主力出货 (ddx < -0.5 && mainNetRatio < -5.0)
assertEqual(
  calculateControlRating({ ddx: -0.6, mainNetRatio: -5.1, changePct: -1.0 }),
  '主力出货',
  'ddx=-0.6, ratio=-5.1 -> 主力出货'
);
assertEqual(
  calculateControlRating({ ddx: -0.5, mainNetRatio: -5.1 }),
  '中性',
  'Boundary ddx = -0.5 (requires < -0.5) -> NOT 主力出货'
);
assertEqual(
  calculateControlRating({ ddx: -0.6, mainNetRatio: -5.0 }),
  '中性',
  'Boundary mainNetRatio = -5.0 (requires < -5.0) -> NOT 主力出货'
);

// Tier 5: 中性 (Default)
assertEqual(
  calculateControlRating({ ddx: 0.1, mainNetRatio: 1.0, changePct: 0.1 }),
  '中性',
  'Mild activity -> 中性'
);
assertEqual(
  calculateControlRating({ ddx: -0.2, mainNetRatio: -2.0, changePct: -0.3 }),
  '中性',
  'Mild outflow -> 中性'
);

// Priority & Edge Case Analysis
console.log('\nTesting Priority & Edge Cases in Control Rating...');
assertEqual(
  calculateControlRating({ ddx: 0.6, mainNetRatio: 12.0, continuousRedDays: 4, changePct: -0.8 }),
  '震荡洗盘',
  'High control params but price dropped (chg < -0.5) -> evaluates to 震荡洗盘 due to rule 1 priority'
);

// Edge Case: Severe single-day dumping (ddx = -2.0, ratio = -8.0) when 5-day ddx5d = 3.5
// Rule 2 checks d5 > 3.0 before Rule 4 (主力出货). Result is '高度控盘' despite severe outflow on day.
const dumpingWithHigh5dDdx = calculateControlRating({
  ddx: -2.0,
  mainNetRatio: -8.0,
  changePct: -3.0,
  continuousRedDays: 0,
  ddx5d: 3.5,
});
console.log(`  [INFO] Heavy dumping day with ddx5d=3.5 rated as: ${dumpingWithHigh5dDdx}`);
assertEqual(dumpingWithHigh5dDdx, '高度控盘', 'Heavy dumping day rated as 高度控盘 because ddx5d > 3.0 rule precedes Rule 4');

// ----------------------------------------------------
// 8. Series Calculation (calculateDdeSeries)
// ----------------------------------------------------
console.log('\n8. Testing calculateDdeSeries...');

// Test empty / invalid input
assertEqual(calculateDdeSeries([]).length, 0, 'Empty array returns empty array');
assertEqual(calculateDdeSeries(null).length, 0, 'null returns empty array');
assertEqual(calculateDdeSeries('invalid').length, 0, 'string returns empty array');

// Test multi-day series with field aliases and continuous red days
const mockRawSeries = [
  // Day 1: Red (ddx > 0)
  { date: '2026-08-01', superLargeNet: 1000000, largeNet: 1000000, floatCapitalization: 100000000, changePct: 0.5, totalTurnover: 20000000 },
  // Day 2: Red
  { date: '2026-08-02', superLargeNet: 1500000, largeNet: 1500000, floatCapitalization: 100000000, changePct: 1.0, totalTurnover: 25000000 },
  // Day 3: Red
  { date: '2026-08-03', superLargeNet: 2000000, largeNet: 2000000, floatCapitalization: 100000000, changePct: 1.5, totalTurnover: 30000000 },
  // Day 4: Outflow, but accumulated 5d DDX is 7.0 > 3.0 -> rated '高度控盘'
  { date: '2026-08-04', superLargeNet: -1000000, largeNet: -1000000, floatCapitalization: 100000000, changePct: -1.0, totalTurnover: 20000000 },
  // Day 5: Red again
  { date: '2026-08-05', superLargeNet: 1000000, largeNet: 1000000, floatCapitalization: 100000000, changePct: 0.8, totalTurnover: 20000000 },
];

const seriesResults = calculateDdeSeries(mockRawSeries);
assertEqual(seriesResults.length, 5, 'Series returned 5 processed days');

// Day 1 check: DDX = (1M + 1M)/100M * 100 = 2.000%, continuousRedDays = 1
assertEqual(seriesResults[0].ddx, 2, 'Day 1 DDX = 2.0');
assertEqual(seriesResults[0].continuousRedDays, 1, 'Day 1 continuousRedDays = 1');
assertEqual(seriesResults[0].rating, '主力建仓', 'Day 1 rating = 主力建仓');

// Day 2 check: DDX = 3.000%, continuousRedDays = 2
assertEqual(seriesResults[1].ddx, 3, 'Day 2 DDX = 3.0');
assertEqual(seriesResults[1].continuousRedDays, 2, 'Day 2 continuousRedDays = 2');

// Day 3 check: DDX = 4.000%, continuousRedDays = 3, ddx5d = 2 + 3 + 4 = 9.0 -> 高度控盘
assertEqual(seriesResults[2].ddx, 4, 'Day 3 DDX = 4.0');
assertEqual(seriesResults[2].continuousRedDays, 3, 'Day 3 continuousRedDays = 3');
assertEqual(seriesResults[2].ddx5d, 9, 'Day 3 ddx5d = 9.0');
assertEqual(seriesResults[2].rating, '高度控盘', 'Day 3 rating = 高度控盘');

// Day 4 check: Outflow (DDX = -2.000%), continuousRedDays resets to 0, but ddx5d is 7.0 -> 高度控盘
assertEqual(seriesResults[3].ddx, -2, 'Day 4 DDX = -2.0');
assertEqual(seriesResults[3].continuousRedDays, 0, 'Day 4 continuousRedDays reset to 0');
assertEqual(seriesResults[3].rating, '高度控盘', 'Day 4 rating = 高度控盘 (due to ddx5d=7.0 > 3.0)');

// Day 5 check: Red again, DDX = 2.000%, continuousRedDays = 1
assertEqual(seriesResults[4].ddx, 2, 'Day 5 DDX = 2.0');
assertEqual(seriesResults[4].continuousRedDays, 1, 'Day 5 continuousRedDays = 1');

// Test EastMoney Alias Keys (f51, f56, f55, f54, f53, f62, f63)
console.log('\n9. Testing EastMoney raw f-key mapping in calculateDdeSeries...');
const emRawData = [{
  f51: '2026-08-11', // trade date
  f56: 3000000,       // super large net
  f55: 2000000,       // large net
  f54: 1000000,       // medium net
  f53: 500000,        // small net
  f62: 25.5,          // close price
  f63: 2.5,           // change pct
  f57: 15.0,          // main net ratio (%)
}];

const emResults = calculateDdeSeries(emRawData);
assertEqual(emResults[0].tradeDate, '2026-08-11', 'EastMoney f51 date mapped correctly');
assertEqual(emResults[0].superLargeNet, 3000000, 'EastMoney f56 superLargeNet mapped correctly');
assertEqual(emResults[0].largeNet, 2000000, 'EastMoney f55 largeNet mapped correctly');
assertEqual(emResults[0].mediumNet, 1000000, 'EastMoney f54 mediumNet mapped correctly');
assertEqual(emResults[0].smallNet, 500000, 'EastMoney f53 smallNet mapped correctly');
assertEqual(emResults[0].close, 25.5, 'EastMoney f62 close price mapped correctly');
assertEqual(emResults[0].changePct, 2.5, 'EastMoney f63 changePct mapped correctly');
assertEqual(emResults[0].mainInflow, 5000000, 'EastMoney mainInflow = 5M');
assertEqual(emResults[0].mainRatio, 15.0, 'EastMoney mainRatio = 15.0');
// DDX fallback from mainRatio (15.0 * 0.1 = 1.5)
assertEqual(emResults[0].ddx, 1.5, 'DDX fallback from mainRatio = 1.5%');
// DDY fallback from DDX (1.5 * 0.8 = 1.2)
assertEqual(emResults[0].ddy, 1.2, 'DDY fallback from DDX = 1.2%');

// ----------------------------------------------------
// 10. Performance & Scalability Stress Test (100,000 records)
// ----------------------------------------------------
console.log('\n10. Testing Performance with 100,000 daily records...');
const largeDataset = [];
const startDate = new Date('2000-01-01');
for (let i = 0; i < 100000; i++) {
  const d = new Date(startDate);
  d.setDate(d.getDate() + i);
  largeDataset.push({
    date: d.toISOString().split('T')[0],
    superLargeNet: (i % 5 === 0 ? -1 : 1) * (1000000 + (i % 100) * 10000),
    largeNet: (i % 3 === 0 ? -1 : 1) * (500000 + (i % 50) * 5000),
    mediumNet: (i % 2 === 0 ? -1 : 1) * 200000,
    smallNet: (i % 4 === 0 ? -1 : 1) * 50000,
    floatCapitalization: 500000000,
    close: 10 + (i % 20),
    changePct: (i % 7) - 3.5,
    totalTurnover: 50000000,
  });
}

const t0 = Date.now();
const largeResults = calculateDdeSeries(largeDataset);
const t1 = Date.now();
const duration = t1 - t0;

assertEqual(largeResults.length, 100000, 'Processed 100,000 records successfully');
assert(duration < 2000, `Performance benchmark: 100k records processed in ${duration}ms (< 2000ms limit)`);
console.log(`  [PERF] 100,000 records calculated in ${duration}ms (~${(duration / 100).toFixed(2)}ms per 1k records)`);

// ----------------------------------------------------
// 11. Malformed & Corrupted Data Stress Test
// ----------------------------------------------------
console.log('\n11. Testing Malformed & Corrupted Data Resilience...');
const corruptedData = [
  {}, // completely empty object
  { close: "invalid", changePct: undefined, superLargeNet: null },
  { f51: '2026-08-11', f56: 'not_a_number', f55: NaN },
  { date: '2026-08-12', superLargeNet: Infinity, largeNet: -Infinity, floatCapitalization: 0 },
];

let corruptedResults;
let didCrash = false;
try {
  corruptedResults = calculateDdeSeries(corruptedData);
} catch (e) {
  didCrash = true;
}

assert(!didCrash, 'calculateDdeSeries does not throw/crash on malformed data');
assertEqual(corruptedResults.length, 4, 'Processed all 4 corrupted items safely');
assertEqual(corruptedResults[0].rating, '中性', 'Empty record safely defaults to 中性 rating');
assertEqual(corruptedResults[1].superLargeNet, 0, 'null superLargeNet defaults to 0');
assert(Number.isNaN(corruptedResults[2].superLargeNet), 'Non-numeric string f56 evaluates to NaN (observed NaN propagation)');


// ----------------------------------------------------
// 12. Extreme Numerical Values Stress Test
// ----------------------------------------------------
console.log('\n12. Testing Extreme Numerical Values...');
assertEqual(calculateMainNetRatio(Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER), 100, 'MAX_SAFE_INTEGER ratio = 100%');
assertEqual(calculateDDX(1e12, 1e12, 1e14), 2, 'Trillion-level numbers calculated accurately without overflow');
assertEqual(calculateDDX(0.00001, 0.00002, 1000000), 0, 'Micro amounts round properly to 0.000');

console.log('\n====================================================');
console.log(`Summary: Passed ${passed} tests, Failed ${failed} tests.`);
console.log('====================================================\n');

if (failed > 0) {
  console.error('FAILED TESTS SUMMARY:');
  failures.forEach(f => console.error(f));
  process.exit(1);
} else {
  console.log('ALL TESTS PASSED SUCCESSFULLY!');
  process.exit(0);
}

