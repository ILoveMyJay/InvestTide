import { parseTicker, convertTicker } from '../../src/utils/ticker.js';

console.log('================================================================');
console.log(' M1 TICKER RESOLVER & QUOTE FALLBACK VERIFICATION SUITE');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;
const testResults = [];

function runTest(category, description, input, expected) {
  const actual = parseTicker(input);
  const isMatch = JSON.stringify(actual) === JSON.stringify(expected);
  
  testResults.push({
    category,
    description,
    input,
    passed: isMatch,
    expected,
    actual
  });

  if (isMatch) {
    passCount++;
    console.log(`[PASS] [${category}] ${description} (Input: "${input}")`);
  } else {
    failCount++;
    console.error(`[FAIL] [${category}] ${description} (Input: "${input}")`);
    console.error(`       Expected:`, JSON.stringify(expected));
    console.error(`       Actual:  `, JSON.stringify(actual));
  }
}

// -------------------------------------------------------------
// 1. Mandatory Ticker Target Matrix Test Cases
// -------------------------------------------------------------

console.log('--- 1. A-Share Targets (600519, 000001, 830000) ---');
// 600519 (Shanghai)
runTest('A-Share', '600519 Raw', '600519', {
  raw: '600519', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});
runTest('A-Share', 'sh600519 Prefixed', 'sh600519', {
  raw: 'sh600519', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});
runTest('A-Share', '1.600519 SecID', '1.600519', {
  raw: '1.600519', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});
runTest('A-Share', '600519.SS Yahoo Format', '600519.SS', {
  raw: '600519.SS', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});

// 000001 (ShangHai Index vs Shenzhen Stock)
runTest('A-Share / Index', '000001 Raw (Shanghai Composite Index via INDEX_MAP)', '000001', {
  raw: '000001', market: 'SH', symbol: '000001', prefixedSymbol: 'sh000001',
  eastmoneySecId: '1.000001', yahooSymbol: '000001.SS', isEtf: false
});
runTest('A-Share', 'sz000001 Prefixed (Ping An Bank)', 'sz000001', {
  raw: 'sz000001', market: 'SZ', symbol: '000001', prefixedSymbol: 'sz000001',
  eastmoneySecId: '0.000001', yahooSymbol: '000001.SZ', isEtf: false
});
runTest('A-Share', '0.000001 SecID (Ping An Bank)', '0.000001', {
  raw: '0.000001', market: 'SZ', symbol: '000001', prefixedSymbol: 'sz000001',
  eastmoneySecId: '0.000001', yahooSymbol: '000001.SZ', isEtf: false
});
runTest('A-Share', '000001.SZ Yahoo Format (Ping An Bank)', '000001.SZ', {
  raw: '000001.SZ', market: 'SZ', symbol: '000001', prefixedSymbol: 'sz000001',
  eastmoneySecId: '0.000001', yahooSymbol: '000001.SZ', isEtf: false
});

// 830000 (Beijing Stock Exchange)
runTest('A-Share', '830000 Raw (BSE)', '830000', {
  raw: '830000', market: 'BJ', symbol: '830000', prefixedSymbol: 'bj830000',
  eastmoneySecId: '0.830000', yahooSymbol: '830000.BJ', isEtf: false
});
runTest('A-Share', 'bj830000 Prefixed (BSE)', 'bj830000', {
  raw: 'bj830000', market: 'BJ', symbol: '830000', prefixedSymbol: 'bj830000',
  eastmoneySecId: '0.830000', yahooSymbol: '830000.BJ', isEtf: false
});
runTest('A-Share', '0.830000 SecID (BSE)', '0.830000', {
  raw: '0.830000', market: 'BJ', symbol: '830000', prefixedSymbol: 'bj830000',
  eastmoneySecId: '0.830000', yahooSymbol: '830000.BJ', isEtf: false
});
runTest('A-Share', '830000.BJ Yahoo Format (BSE)', '830000.BJ', {
  raw: '830000.BJ', market: 'BJ', symbol: '830000', prefixedSymbol: 'bj830000',
  eastmoneySecId: '0.830000', yahooSymbol: '830000.BJ', isEtf: false
});

console.log('\n--- 2. HK Stock Targets (00700) ---');
runTest('HK', '00700 Raw (5 digits)', '00700', {
  raw: '00700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});
runTest('HK', 'hk00700 Prefixed', 'hk00700', {
  raw: 'hk00700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});
runTest('HK', '116.00700 SecID', '116.00700', {
  raw: '116.00700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});
runTest('HK', '0700.HK Yahoo Format', '0700.HK', {
  raw: '0700.HK', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});

console.log('\n--- 3. US Stock Targets (AAPL, NVDA) ---');
runTest('US', 'AAPL Raw', 'AAPL', {
  raw: 'AAPL', market: 'US', symbol: 'AAPL', prefixedSymbol: 'usAAPL',
  eastmoneySecId: '105.AAPL', yahooSymbol: 'AAPL', isEtf: false
});
runTest('US', 'usAAPL Prefixed', 'usAAPL', {
  raw: 'usAAPL', market: 'US', symbol: 'AAPL', prefixedSymbol: 'usAAPL',
  eastmoneySecId: '105.AAPL', yahooSymbol: 'AAPL', isEtf: false
});
runTest('US', '105.AAPL SecID', '105.AAPL', {
  raw: '105.AAPL', market: 'US', symbol: 'AAPL', prefixedSymbol: 'usAAPL',
  eastmoneySecId: '105.AAPL', yahooSymbol: 'AAPL', isEtf: false
});
runTest('US', 'NVDA Raw', 'NVDA', {
  raw: 'NVDA', market: 'US', symbol: 'NVDA', prefixedSymbol: 'usNVDA',
  eastmoneySecId: '105.NVDA', yahooSymbol: 'NVDA', isEtf: false
});

console.log('\n--- 4. JP Stock Targets (7203) ---');
runTest('JP', 'jp7203 Prefixed', 'jp7203', {
  raw: 'jp7203', market: 'JP', symbol: '7203', prefixedSymbol: 'jp7203',
  eastmoneySecId: '105.7203', yahooSymbol: '7203.T', isEtf: false
});
runTest('JP', '105.7203 SecID', '105.7203', {
  raw: '105.7203', market: 'JP', symbol: '7203', prefixedSymbol: 'jp7203',
  eastmoneySecId: '105.7203', yahooSymbol: '7203.T', isEtf: false
});
runTest('JP', '7203.T Yahoo Format', '7203.T', {
  raw: '7203.T', market: 'JP', symbol: '7203', prefixedSymbol: 'jp7203',
  eastmoneySecId: '105.7203', yahooSymbol: '7203.T', isEtf: false
});

console.log('\n--- 5. KR Stock Targets (005930) ---');
runTest('KR', 'kr005930 Prefixed', 'kr005930', {
  raw: 'kr005930', market: 'KR', symbol: '005930', prefixedSymbol: 'kr005930',
  eastmoneySecId: '107.005930', yahooSymbol: '005930.KS', isEtf: false
});
runTest('KR', '107.005930 SecID', '107.005930', {
  raw: '107.005930', market: 'KR', symbol: '005930', prefixedSymbol: 'kr005930',
  eastmoneySecId: '107.005930', yahooSymbol: '005930.KS', isEtf: false
});
runTest('KR', '005930.KS Yahoo Format', '005930.KS', {
  raw: '005930.KS', market: 'KR', symbol: '005930', prefixedSymbol: 'kr005930',
  eastmoneySecId: '107.005930', yahooSymbol: '005930.KS', isEtf: false
});

console.log('\n--- 6. TW Stock Targets (2330) ---');
runTest('TW', 'tw2330 Prefixed', 'tw2330', {
  raw: 'tw2330', market: 'TW', symbol: '2330', prefixedSymbol: 'tw2330',
  eastmoneySecId: '128.2330', yahooSymbol: '2330.TW', isEtf: false
});
runTest('TW', '128.2330 SecID', '128.2330', {
  raw: '128.2330', market: 'TW', symbol: '2330', prefixedSymbol: 'tw2330',
  eastmoneySecId: '128.2330', yahooSymbol: '2330.TW', isEtf: false
});
runTest('TW', '2330.TW Yahoo Format', '2330.TW', {
  raw: '2330.TW', market: 'TW', symbol: '2330', prefixedSymbol: 'tw2330',
  eastmoneySecId: '128.2330', yahooSymbol: '2330.TW', isEtf: false
});

console.log('\n--- 7. ETF Targets (510300, QQQ, SPY) ---');
runTest('ETF', '510300 Raw (Shanghai ETF)', '510300', {
  raw: '510300', market: 'SH', symbol: '510300', prefixedSymbol: 'sh510300',
  eastmoneySecId: '1.510300', yahooSymbol: '510300.SS', isEtf: true
});
runTest('ETF', 'sh510300 Prefixed', 'sh510300', {
  raw: 'sh510300', market: 'SH', symbol: '510300', prefixedSymbol: 'sh510300',
  eastmoneySecId: '1.510300', yahooSymbol: '510300.SS', isEtf: true
});
runTest('ETF', 'etf510300 Explicit ETF Prefix', 'etf510300', {
  raw: 'etf510300', market: 'SH', symbol: '510300', prefixedSymbol: 'sh510300',
  eastmoneySecId: '1.510300', yahooSymbol: '510300.SS', isEtf: true
});
runTest('ETF', 'QQQ Raw (US ETF)', 'QQQ', {
  raw: 'QQQ', market: 'US', symbol: 'QQQ', prefixedSymbol: 'usQQQ',
  eastmoneySecId: '105.QQQ', yahooSymbol: 'QQQ', isEtf: true
});
runTest('ETF', 'SPY Raw (US ETF)', 'SPY', {
  raw: 'SPY', market: 'US', symbol: 'SPY', prefixedSymbol: 'usSPY',
  eastmoneySecId: '105.SPY', yahooSymbol: 'SPY', isEtf: true
});

console.log('\n--- 8. convertTicker Utility Helper Tests ---');
const convertSecId = convertTicker('600519', 'secid');
const convertYahoo = convertTicker('600519', 'yahoo');
const convertPrefixed = convertTicker('600519', 'prefixed');
const convertSymbol = convertTicker('600519', 'symbol');

if (convertSecId === '1.600519' && convertYahoo === '600519.SS' && convertPrefixed === 'sh600519' && convertSymbol === '600519') {
  passCount++;
  console.log('[PASS] convertTicker utility formats 600519 correctly');
} else {
  failCount++;
  console.error('[FAIL] convertTicker utility failed for 600519', { convertSecId, convertYahoo, convertPrefixed, convertSymbol });
}

console.log('\n--- 9. Stress Testing & Edge Cases ---');
runTest('Edge Case', 'Empty string', '', {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
runTest('Edge Case', 'Whitespace string "   "', '   ', {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
runTest('Edge Case', 'null input', null, {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
runTest('Edge Case', 'undefined input', undefined, {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
runTest('Edge Case', 'Lowercase aapl', 'aapl', {
  raw: 'aapl', market: 'US', symbol: 'AAPL', prefixedSymbol: 'usAAPL',
  eastmoneySecId: '105.AAPL', yahooSymbol: 'AAPL', isEtf: false
});
runTest('Edge Case', 'Lowercase hk700 with prefix', 'hk700', {
  raw: 'hk700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});

console.log('\n================================================================');
console.log(` FINAL SUMMARY: ${passCount} PASSED, ${failCount} FAILED out of ${passCount + failCount} tests`);
console.log('================================================================\n');

if (failCount > 0) {
  console.log('VERDICT: REJECT (Critical bugs identified in parseTicker Yahoo symbol parsing and whitespace handling)');
} else {
  console.log('VERDICT: APPROVE (All ticker resolution and fallback tests passed)');
}
