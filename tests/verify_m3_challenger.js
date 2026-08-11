// tests/verify_m3_challenger.js
// Empirical Verification Suite by m3_challenger_2 for Milestone 3

import assert from 'node:assert';
import { detectDdeRedSignals } from '../src/strategies/ddeRed.js';
import { calculateDdeSeries } from '../src/utils/dde.js';
import { formatPrice, formatChange, formatAmount } from '../src/utils/format.js';

let passed = 0;
let failed = 0;
const testResults = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    testResults.push({ name, status: 'PASS' });
    console.log(`✓ PASS: ${name}`);
  } catch (err) {
    failed++;
    testResults.push({ name, status: 'FAIL', error: err.message });
    console.error(`✗ FAIL: ${name}\n  ${err.stack || err.message}`);
  }
}

console.log('====================================================');
console.log('   M3 Challenger Empirical Verification Suite       ');
console.log('====================================================\n');

// ----------------------------------------------------
// Section 1: ddeRed.js Strategy Scanner Tests
// ----------------------------------------------------
console.log('--- Section 1: ddeRed.js Strategy Scanner Tests ---');

test('detectDdeRedSignals: returns empty array for empty or invalid input', () => {
  assert.deepStrictEqual(detectDdeRedSignals([]), []);
  assert.deepStrictEqual(detectDdeRedSignals(null), []);
  assert.deepStrictEqual(detectDdeRedSignals(undefined), []);
});

test('detectDdeRedSignals: continuous red days detection (3~5 days)', () => {
  // Create mock DDE series with 6 continuous red days
  const mockSeries = [
    { date: '2026-08-01', ddx: 0.5, continuousRedDays: 1, ddx5d: 0.5, mainRatio: 3.0, controlRating: '中性', close: 10 },
    { date: '2026-08-02', ddx: 0.6, continuousRedDays: 2, ddx5d: 1.1, mainRatio: 4.0, controlRating: '主力建仓', close: 10.5 },
    { date: '2026-08-03', ddx: 0.7, continuousRedDays: 3, ddx5d: 1.8, mainRatio: 5.5, controlRating: '主力建仓', close: 11 },
    { date: '2026-08-04', ddx: 0.8, continuousRedDays: 4, ddx5d: 2.6, mainRatio: 6.5, controlRating: '高度控盘', close: 11.8 },
    { date: '2026-08-05', ddx: 0.9, continuousRedDays: 5, ddx5d: 3.5, mainRatio: 8.0, controlRating: '高度控盘', close: 12.5 },
    { date: '2026-08-06', ddx: 0.4, continuousRedDays: 6, ddx5d: 3.4, mainRatio: 7.0, controlRating: '高度控盘', close: 12.8 },
  ];

  const signals = detectDdeRedSignals(mockSeries);

  // Signals should be triggered ONLY on redDays === 3, 4, 5
  assert.strictEqual(signals.length, 3, `Expected 3 signals for 6 red days, got ${signals.length}`);
  assert.strictEqual(signals[0].redDays, 3);
  assert.strictEqual(signals[0].type, 'BUY');
  assert.strictEqual(signals[1].redDays, 4);
  assert.strictEqual(signals[1].type, 'BUY');
  assert.strictEqual(signals[2].redDays, 5);
  assert.strictEqual(signals[2].type, 'BUY');
});

test('detectDdeRedSignals: confidence scoring calculation logic', () => {
  // Scenario 1: redDays = 3, ddx5d = 1.8 (< 2.5), rating = '中性' -> base 80
  const series1 = [
    { date: '2026-08-01', ddx: 0.5, continuousRedDays: 1, ddx5d: 0.5, controlRating: '中性', close: 10 },
    { date: '2026-08-02', ddx: 0.5, continuousRedDays: 2, ddx5d: 1.0, controlRating: '中性', close: 10.5 },
    { date: '2026-08-03', ddx: 0.5, continuousRedDays: 3, ddx5d: 1.5, controlRating: '中性', close: 11 },
  ];
  const sig1 = detectDdeRedSignals(series1);
  assert.strictEqual(sig1[0].confidence, 80, `Scenario 1 expected 80, got ${sig1[0].confidence}`);

  // Scenario 2: redDays = 3, ddx5d = 3.0 (>= 2.5), rating = '主力建仓' -> 80 + 5 + 5 = 90
  const series2 = [
    { date: '2026-08-01', ddx: 0.5, continuousRedDays: 1, ddx5d: 0.5, controlRating: '主力建仓', close: 10 },
    { date: '2026-08-02', ddx: 0.5, continuousRedDays: 2, ddx5d: 1.0, controlRating: '主力建仓', close: 10.5 },
    { date: '2026-08-03', ddx: 2.0, continuousRedDays: 3, ddx5d: 3.0, controlRating: '主力建仓', close: 11 },
  ];
  const sig2 = detectDdeRedSignals(series2);
  assert.strictEqual(sig2[0].confidence, 90, `Scenario 2 expected 90, got ${sig2[0].confidence}`);

  // Scenario 3: redDays = 5 (>= 5: +10), ddx5d = 4.0 (>= 2.5: +5), rating = '高度控盘' (+5) -> 80+10+5+5 = 100 -> capped at 95
  const series3 = [
    { date: '2026-08-01', ddx: 0.8, continuousRedDays: 1, ddx5d: 0.8, controlRating: '高度控盘', close: 10 },
    { date: '2026-08-02', ddx: 0.8, continuousRedDays: 2, ddx5d: 1.6, controlRating: '高度控盘', close: 10.5 },
    { date: '2026-08-03', ddx: 0.8, continuousRedDays: 3, ddx5d: 2.4, controlRating: '高度控盘', close: 11 },
    { date: '2026-08-04', ddx: 0.8, continuousRedDays: 4, ddx5d: 3.2, controlRating: '高度控盘', close: 11.5 },
    { date: '2026-08-05', ddx: 0.8, continuousRedDays: 5, ddx5d: 4.0, controlRating: '高度控盘', close: 12.0 },
  ];
  const sig3 = detectDdeRedSignals(series3);
  const sigDay5 = sig3.find(s => s.redDays === 5);
  assert.strictEqual(sigDay5.confidence, 95, `Scenario 3 expected capped 95, got ${sigDay5.confidence}`);
});

test('detectDdeRedSignals: BUY & SELL signal lifecycle transition', () => {
  // Test transition: 3 red days -> BUY, then 4th day green -> SELL
  const lifecycleSeries = [
    { date: '2026-08-01', ddx: 0.5, continuousRedDays: 1, ddx5d: 0.5, controlRating: '主力建仓', close: 10 },
    { date: '2026-08-02', ddx: 0.6, continuousRedDays: 2, ddx5d: 1.1, controlRating: '主力建仓', close: 10.5 },
    { date: '2026-08-03', ddx: 0.7, continuousRedDays: 3, ddx5d: 1.8, controlRating: '高度控盘', close: 11 },
    { date: '2026-08-04', ddx: -0.4, continuousRedDays: 0, ddx5d: 1.4, controlRating: '震荡洗盘', close: 10.8 },
  ];

  const signals = detectDdeRedSignals(lifecycleSeries);

  assert.strictEqual(signals.length, 2, `Expected 2 signals (BUY and SELL), got ${signals.length}`);
  assert.strictEqual(signals[0].type, 'BUY');
  assert.strictEqual(signals[0].date, '2026-08-03');
  assert.strictEqual(signals[1].type, 'SELL');
  assert.strictEqual(signals[1].date, '2026-08-04');
  assert.strictEqual(signals[1].confidence, 78);
  assert.strictEqual(signals[1].strategyName, 'DDE 翻绿离场');
  assert.ok(signals[1].reason.includes('连续 3 日大单飘红后'), `Reason should mention previous 3 red days`);
});

test('detectDdeRedSignals: raw K-line data automatic DDE calculation & 5d DDX verification', () => {
  const rawKlineData = [
    { date: '2026-08-01', superLargeNet: 1000000, largeNet: 500000, floatCapitalization: 500000000, changePct: 1.0, close: 10 },
    { date: '2026-08-02', superLargeNet: 1200000, largeNet: 600000, floatCapitalization: 500000000, changePct: 1.2, close: 10.5 },
    { date: '2026-08-03', superLargeNet: 1500000, largeNet: 800000, floatCapitalization: 500000000, changePct: 1.5, close: 11 },
  ];

  const signals = detectDdeRedSignals(rawKlineData);
  assert.strictEqual(signals.length, 1);
  assert.strictEqual(signals[0].redDays, 3);
  assert.strictEqual(signals[0].type, 'BUY');
  assert.ok(signals[0].ddx5d > 0, `5d DDX should be calculated and positive`);
});

// ----------------------------------------------------
// Section 2: MainFundLeaderboard Data Formatting & Sorting Logic Tests
// ----------------------------------------------------
console.log('\n--- Section 2: MainFundLeaderboard Data Formatting & Sorting Logic Tests ---');

test('formatPrice logic handles numbers, null, undefined, NaN', () => {
  assert.strictEqual(formatPrice(12.3456), '12.35');
  assert.strictEqual(formatPrice(12), '12.00');
  assert.strictEqual(formatPrice(0), '0.00');
  assert.strictEqual(formatPrice(null), '--');
  assert.strictEqual(formatPrice(undefined), '--');
  assert.strictEqual(formatPrice(NaN), '--');
});

test('formatChange logic handles positive, negative, zero, and missing values', () => {
  assert.strictEqual(formatChange(5.2), '+5.20%');
  assert.strictEqual(formatChange(-3.1415), '-3.14%');
  assert.strictEqual(formatChange(0), '0.00%');
  assert.strictEqual(formatChange(null), '--%');
  assert.strictEqual(formatChange(undefined), '--%');
});

test('formatAmount logic formats units (万, 亿, 万亿) and signs correctly', () => {
  assert.strictEqual(formatAmount(500), '500');
  assert.strictEqual(formatAmount(50000), '5.00万');
  assert.strictEqual(formatAmount(123456789), '1.23亿');
  assert.strictEqual(formatAmount(2500000000000), '2.50万亿');

  // Negative amounts
  assert.strictEqual(formatAmount(-50000), '-5.00万');
  assert.strictEqual(formatAmount(-123456789), '-1.23亿');

  // Boundary/Invalid values
  assert.strictEqual(formatAmount(null), '--');
  assert.strictEqual(formatAmount(undefined), '--');
});

test('MainFundLeaderboard sorting logic (numeric & string, asc/desc)', () => {
  const sampleList = [
    { code: '600519', name: '贵州茅台', price: 1800, changePercent: 2.5, mainNetInflow: 50000000, mainRatio: 12.5, ddx: 1.5, rating: '高度控盘' },
    { code: '000001', name: '平安银行', price: 12, changePercent: -0.5, mainNetInflow: 20000000, mainRatio: 5.0, ddx: 0.8, rating: '主力建仓' },
    { code: '300750', name: '宁德时代', price: 220, changePercent: 5.0, mainNetInflow: 80000000, mainRatio: 15.0, ddx: 2.2, rating: '高度控盘' },
  ];

  // Sorting helper mimicking MainFundLeaderboard's useMemo sorting logic
  function sortItems(items, sortField, sortAsc) {
    const result = [...items];
    result.sort((a, b) => {
      let valA = a[sortField] ?? 0;
      let valB = b[sortField] ?? 0;
      if (typeof valA === 'string') valA = valA.localeCompare(valB);
      return sortAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });
    return result;
  }

  // Descending by mainNetInflow (default)
  const byInflowDesc = sortItems(sampleList, 'mainNetInflow', false);
  assert.strictEqual(byInflowDesc[0].code, '300750'); // 80M
  assert.strictEqual(byInflowDesc[1].code, '600519'); // 50M
  assert.strictEqual(byInflowDesc[2].code, '000001'); // 20M

  // Ascending by mainNetInflow
  const byInflowAsc = sortItems(sampleList, 'mainNetInflow', true);
  assert.strictEqual(byInflowAsc[0].code, '000001');

  // Descending by ddx
  const byDdxDesc = sortItems(sampleList, 'ddx', false);
  assert.strictEqual(byDdxDesc[0].code, '300750'); // 2.2

  // Ascending by price
  const byPriceAsc = sortItems(sampleList, 'price', true);
  assert.strictEqual(byPriceAsc[0].code, '000001'); // 12
  assert.strictEqual(byPriceAsc[2].code, '600519'); // 1800

  // String sort by name asc
  const byNameAsc = sortItems(sampleList, 'name', true);
  assert.strictEqual(byNameAsc[0].name, '宁德时代');
});

test('MainFundLeaderboard search filtering logic', () => {
  const sampleList = [
    { code: '600519', name: '贵州茅台', symbol: 'sh600519' },
    { code: '000001', name: '平安银行', symbol: 'sz000001' },
    { code: '300750', name: '宁德时代', symbol: 'sz300750' },
  ];

  function filterItems(items, query) {
    if (!query.trim()) return items;
    const q = query.trim().toLowerCase();
    return items.filter(item =>
      (item.name && item.name.toLowerCase().includes(q)) ||
      (item.code && item.code.toLowerCase().includes(q)) ||
      (item.symbol && item.symbol.toLowerCase().includes(q))
    );
  }

  // Search by code prefix
  assert.strictEqual(filterItems(sampleList, '600').length, 1);
  assert.strictEqual(filterItems(sampleList, '600')[0].code, '600519');

  // Search by Chinese name
  assert.strictEqual(filterItems(sampleList, '茅台').length, 1);
  assert.strictEqual(filterItems(sampleList, '茅台')[0].code, '600519');

  // Search by symbol prefix case-insensitive
  assert.strictEqual(filterItems(sampleList, 'SZ000001').length, 1);

  // Empty query returns all
  assert.strictEqual(filterItems(sampleList, '  ').length, 3);
});

// ----------------------------------------------------
// Summary
// ----------------------------------------------------
console.log('\n====================================================');
console.log(`Verification Finished: Total=${passed + failed}, Passed=${passed}, Failed=${failed}`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
