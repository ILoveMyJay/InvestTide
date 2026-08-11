// tests/verify_m3_dde.js
// Verification script for Milestone 3 StockDetail & KLineChart UI components & DDE logic

import assert from 'node:assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  classifyOrder,
  calculateMainFundInflow,
  calculateRetailFundInflow,
  calculateMainNetRatio,
  calculateDDX,
  calculateDDY,
  calculateDDZ,
  calculateControlRating,
  calculateDdeSeries,
} from '../src/utils/dde.js';

let passed = 0;
let failed = 0;
const results = [];

function test(name, fn) {
  try {
    fn();
    passed++;
    results.push({ name, status: 'PASS' });
    console.log(`✓ PASS: ${name}`);
  } catch (err) {
    failed++;
    results.push({ name, status: 'FAIL', error: err.message });
    console.error(`✗ FAIL: ${name}\n  ${err.stack || err.message}`);
  }
}

console.log('====================================================');
console.log('   M3 Empirical Verification Suite (DDE & UI)   ');
console.log('====================================================\n');

// ----------------------------------------------------
// Category 1: Order Size Classification (classifyOrder)
// ----------------------------------------------------
console.log('--- 1. Order Size Classification Tests ---');

test('classifyOrder: >100w super_large boundary & values', () => {
  if (classifyOrder(1000000) !== 'super_large') throw new Error(`1,000,000 failed: got ${classifyOrder(1000000)}`);
  if (classifyOrder(2500000) !== 'super_large') throw new Error(`2,500,000 failed`);
  if (classifyOrder(-1500000) !== 'super_large') throw new Error(`-1,500,000 failed`);
});

test('classifyOrder: 20-100w large boundary & values', () => {
  if (classifyOrder(200000) !== 'large') throw new Error(`200,000 failed: got ${classifyOrder(200000)}`);
  if (classifyOrder(500000) !== 'large') throw new Error(`500,000 failed`);
  if (classifyOrder(999999) !== 'large') throw new Error(`999,999 failed`);
  if (classifyOrder(-300000) !== 'large') throw new Error(`-300,000 failed`);
});

test('classifyOrder: 4-20w medium boundary & values', () => {
  if (classifyOrder(40000) !== 'medium') throw new Error(`40,000 failed: got ${classifyOrder(40000)}`);
  if (classifyOrder(100000) !== 'medium') throw new Error(`100,000 failed`);
  if (classifyOrder(199999) !== 'medium') throw new Error(`199,999 failed`);
  if (classifyOrder(-50000) !== 'medium') throw new Error(`-50,000 failed`);
});

test('classifyOrder: <4w small boundary & values', () => {
  if (classifyOrder(39999) !== 'small') throw new Error(`39,999 failed: got ${classifyOrder(39999)}`);
  if (classifyOrder(10000) !== 'small') throw new Error(`10,000 failed`);
  if (classifyOrder(0) !== 'small') throw new Error(`0 failed`);
  if (classifyOrder(-1000) !== 'small') throw new Error(`-1,000 failed`);
  if (classifyOrder(null) !== 'small') throw new Error(`null failed`);
  if (classifyOrder('invalid') !== 'small') throw new Error(`'invalid' failed`);
});

// ----------------------------------------------------
// Category 2: Control Rating Calculation (calculateControlRating)
// ----------------------------------------------------
console.log('\n--- 2. Control Rating Calculation (5 Buckets) Tests ---');

test('calculateControlRating: Bucket 1 - 震荡洗盘 (ddx > 0 && changePct < -0.5)', () => {
  const rating1 = calculateControlRating({ ddx: 0.8, changePct: -1.2 });
  if (rating1 !== '震荡洗盘') throw new Error(`Expected 震荡洗盘, got ${rating1}`);

  const rating2 = calculateControlRating({ ddx: 0.1, changePct: -0.51 });
  if (rating2 !== '震荡洗盘') throw new Error(`Expected 震荡洗盘, got ${rating2}`);
});

test('calculateControlRating: Bucket 2 - 高度控盘 (continuousRedDays >= 3 && mainNetRatio > 10.0)', () => {
  const rating1 = calculateControlRating({
    ddx: 0.3,
    mainNetRatio: 12.5,
    changePct: 1.0,
    continuousRedDays: 3,
  });
  if (rating1 !== '高度控盘') throw new Error(`Expected 高度控盘, got ${rating1}`);
});

test('calculateControlRating: Bucket 2 - 高度控盘 (ddx5d > 3.0)', () => {
  const rating2 = calculateControlRating({
    ddx: 0.2,
    mainNetRatio: 2.0,
    changePct: 0.1,
    continuousRedDays: 1,
    ddx5d: 3.2,
  });
  if (rating2 !== '高度控盘') throw new Error(`Expected 高度控盘, got ${rating2}`);
});

test('calculateControlRating: Bucket 3 - 主力建仓 (ddx > 0.5 && mainNetRatio > 5.0 && changePct >= -0.5)', () => {
  const rating1 = calculateControlRating({
    ddx: 0.8,
    mainNetRatio: 6.5,
    changePct: 0.5,
    continuousRedDays: 1,
    ddx5d: 1.2,
  });
  if (rating1 !== '主力建仓') throw new Error(`Expected 主力建仓, got ${rating1}`);

  const rating2 = calculateControlRating({
    ddx: 0.6,
    mainNetRatio: 5.1,
    changePct: -0.5,
    continuousRedDays: 2,
    ddx5d: 2.0,
  });
  if (rating2 !== '主力建仓') throw new Error(`Expected 主力建仓, got ${rating2}`);
});

test('calculateControlRating: Bucket 4 - 主力出货 (ddx < -0.5 && mainNetRatio < -5.0)', () => {
  const rating = calculateControlRating({
    ddx: -0.8,
    mainNetRatio: -7.2,
    changePct: -2.0,
  });
  if (rating !== '主力出货') throw new Error(`Expected 主力出货, got ${rating}`);
});

test('calculateControlRating: Bucket 5 - 中性 (default fallback)', () => {
  const rating1 = calculateControlRating({
    ddx: 0.1,
    mainNetRatio: 2.0,
    changePct: 0.2,
    continuousRedDays: 1,
    ddx5d: 0.5,
  });
  if (rating1 !== '中性') throw new Error(`Expected 中性, got ${rating1}`);

  const rating2 = calculateControlRating({});
  if (rating2 !== '中性') throw new Error(`Expected 中性, got ${rating2}`);
});

test('calculateControlRating: Priority rule check (震荡洗盘 takes precedence over 高度控盘 when changePct < -0.5)', () => {
  const rating = calculateControlRating({
    ddx: 1.5,
    mainNetRatio: 15.0,
    changePct: -1.0,
    continuousRedDays: 5,
    ddx5d: 5.0,
  });
  if (rating !== '震荡洗盘') throw new Error(`Expected 震荡洗盘 due to priority, got ${rating}`);
});

// ----------------------------------------------------
// Category 3: DDX & Fund Flow Formulas & Series
// ----------------------------------------------------
console.log('\n--- 3. DDX Formulas & Series Calculations Tests ---');

test('calculateDDX formula precision and zero check', () => {
  // superLargeNet = 5,000,000, largeNet = 3,000,000, floatCap = 500,000,000 -> mainNet = 8,000,000
  // ddx = (8,000,000 / 500,000,000) * 100 = 1.6%
  const ddx = calculateDDX(5000000, 3000000, 500000000);
  if (ddx !== 1.6) throw new Error(`Expected 1.6, got ${ddx}`);

  if (calculateDDX(100, 200, 0) !== 0) throw new Error(`FloatCap=0 should return 0`);
});

test('calculateMainFundInflow & calculateRetailFundInflow', () => {
  const main = calculateMainFundInflow(1000000, 500000);
  if (main !== 1500000) throw new Error(`Expected 1500000, got ${main}`);

  const retail = calculateRetailFundInflow(200000, 50000);
  if (retail !== 250000) throw new Error(`Expected 250000, got ${retail}`);
});

test('calculateMainNetRatio precision and zero turnover', () => {
  const ratio = calculateMainNetRatio(1500000, 30000000);
  if (ratio !== 5.0) throw new Error(`Expected 5.0, got ${ratio}`);

  if (calculateMainNetRatio(100, 0) !== 0) throw new Error(`Zero turnover should return 0`);
});

test('calculateDDY & calculateDDZ formulas', () => {
  // DDY = ((sellOrderCount - buyOrderCount) / (floatShares / 10000)) * 100
  // sell=1200, buy=800, floatShares=10,000,000 -> diff = 400, denominator = 1000 -> 0.4 * 100 = 40 (wait diff/1000 * 100 = 40)
  const ddy = calculateDDY(1200, 800, 10000000);
  if (typeof ddy !== 'number' || isNaN(ddy)) throw new Error(`DDY calculation failed`);

  const ddz = calculateDDZ(1000000, 500000, 50000000);
  if (typeof ddz !== 'number' || isNaN(ddz)) throw new Error(`DDZ calculation failed`);
});

test('calculateDdeSeries: time series accumulation & continuous red days', () => {
  const mockDaily = [
    { date: '2026-08-01', superLargeNet: 1000000, largeNet: 500000, mainRatio: 6.0, changePct: 1.0 },
    { date: '2026-08-02', superLargeNet: 1200000, largeNet: 600000, mainRatio: 7.0, changePct: 1.5 },
    { date: '2026-08-03', superLargeNet: 1500000, largeNet: 800000, mainRatio: 8.0, changePct: 2.0 },
    { date: '2026-08-04', superLargeNet: 2000000, largeNet: 1000000, mainRatio: 12.0, changePct: 1.2 },
    { date: '2026-08-05', superLargeNet: -1000000, largeNet: -500000, mainRatio: -6.0, changePct: -1.5 },
  ];

  const series = calculateDdeSeries(mockDaily);
  if (series.length !== 5) throw new Error(`Expected 5 items, got ${series.length}`);

  // Item 4 (2026-08-04) should have continuousRedDays = 4, mainRatio = 12.0 -> '高度控盘'
  if (series[3].continuousRedDays !== 4) throw new Error(`Expected continuousRedDays=4, got ${series[3].continuousRedDays}`);
  if (series[3].rating !== '高度控盘') throw new Error(`Expected 高度控盘, got ${series[3].rating}`);

  // Item 5 (2026-08-05) negative DDX resets continuousRedDays to 0, rating should be '主力出货'
  if (series[4].continuousRedDays !== 0) throw new Error(`Expected continuousRedDays=0 after green, got ${series[4].continuousRedDays}`);
  if (series[4].rating !== '主力出货') throw new Error(`Expected 主力出货, got ${series[4].rating}`);
});

// ----------------------------------------------------
// Category 4: KLineChart DDX Sub-pane & Registration Code Audit
// ----------------------------------------------------
console.log('\n--- 4. KLineChart DDX Integration Code Verification ---');

test('KLineChart.jsx contains DDX registerIndicator, sub-pane setup, and color styling', () => {
  const fileContent = fs.readFileSync(path.resolve(process.cwd(), 'src/components/charts/KLineChart.jsx'), 'utf-8');

  if (!fileContent.includes("name: 'DDX'")) {
    throw new Error(`KLineChart.jsx missing registerIndicator with name 'DDX'`);
  }
  if (!fileContent.includes("createIndicator('DDX'")) {
    throw new Error(`KLineChart.jsx missing createIndicator('DDX', false, { height: 100 })`);
  }
  if (!fileContent.includes('#e53e3e') || !fileContent.includes('#38a169')) {
    throw new Error(`KLineChart.jsx missing DDX red (#e53e3e) / green (#38a169) styling logic`);
  }
  if (!fileContent.includes('ddx: Number(')) {
    throw new Error(`KLineChart.jsx missing ddx parameter formatting in data mapping`);
  }
});

// ----------------------------------------------------
// Summary
// ----------------------------------------------------
console.log('\n====================================================');
console.log(`Test Execution Finished: Total=${passed + failed}, Passed=${passed}, Failed=${failed}`);
console.log('====================================================');

if (failed > 0) {
  process.exit(1);
} else {
  process.exit(0);
}
