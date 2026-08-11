import { parseTicker, convertTicker, INDEX_MAP, POPULAR_ETFS } from '../../src/utils/ticker.js';
import { onRequestGet as quoteHandler } from '../../functions/api/quote.ts';
import { onRequestGet as klineHandler } from '../../functions/api/kline.ts';

console.log('=====================================================');
console.log('  M1 REVIEWER 3 COMPREHENSIVE ADVERSARIAL TEST SUITE ');
console.log('=====================================================\n');

let passCount = 0;
let failCount = 0;
const failures = [];

function assertEqual(testName, actual, expected) {
  const actualStr = JSON.stringify(actual);
  const expectedStr = JSON.stringify(expected);
  if (actualStr === expectedStr) {
    passCount++;
    console.log(`[PASS] ${testName}`);
  } else {
    failCount++;
    console.error(`[FAIL] ${testName}`);
    console.error(`  Expected: ${expectedStr}`);
    console.error(`  Actual:   ${actualStr}`);
    failures.push({ testName, expected, actual });
  }
}

// 1. Yahoo Suffix Interception Tests
console.log('--- 1. Yahoo Suffix Interception Tests ---');
assertEqual('Yahoo SS: 600519.SS', parseTicker('600519.SS'), {
  raw: '600519.SS', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});
assertEqual('Yahoo SZ: 000001.SZ', parseTicker('000001.SZ'), {
  raw: '000001.SZ', market: 'SZ', symbol: '000001', prefixedSymbol: 'sz000001',
  eastmoneySecId: '0.000001', yahooSymbol: '000001.SZ', isEtf: false
});
assertEqual('Yahoo BJ: 830001.BJ', parseTicker('830001.BJ'), {
  raw: '830001.BJ', market: 'BJ', symbol: '830001', prefixedSymbol: 'bj830001',
  eastmoneySecId: '0.830001', yahooSymbol: '830001.BJ', isEtf: false
});
assertEqual('Yahoo HK: 0700.HK', parseTicker('0700.HK'), {
  raw: '0700.HK', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});
assertEqual('Yahoo JP: 9984.T', parseTicker('9984.T'), {
  raw: '9984.T', market: 'JP', symbol: '9984', prefixedSymbol: 'jp9984',
  eastmoneySecId: '105.9984', yahooSymbol: '9984.T', isEtf: false
});
assertEqual('Yahoo KR: 005930.KS', parseTicker('005930.KS'), {
  raw: '005930.KS', market: 'KR', symbol: '005930', prefixedSymbol: 'kr005930',
  eastmoneySecId: '107.005930', yahooSymbol: '005930.KS', isEtf: false
});
assertEqual('Yahoo TW: 2330.TW', parseTicker('2330.TW'), {
  raw: '2330.TW', market: 'TW', symbol: '2330', prefixedSymbol: 'tw2330',
  eastmoneySecId: '128.2330', yahooSymbol: '2330.TW', isEtf: false
});

// 2. Global Index Secids (100.) Tests
console.log('\n--- 2. Global Index Secids (100.) Tests ---');
assertEqual('Global Index Secid: 100.N225', parseTicker('100.N225'), {
  raw: '100.N225', market: 'JP', symbol: 'N225', prefixedSymbol: 'jpN225',
  eastmoneySecId: '100.N225', yahooSymbol: '^N225', isEtf: false
});
assertEqual('Global Index Secid: 100.HSI', parseTicker('100.HSI'), {
  raw: '100.HSI', market: 'HK', symbol: 'HSI', prefixedSymbol: 'hkHSI',
  eastmoneySecId: '100.HSI', yahooSymbol: '^HSI', isEtf: false
});
assertEqual('Global Index Secid: 100.NDX', parseTicker('100.NDX'), {
  raw: '100.NDX', market: 'US', symbol: 'NDX', prefixedSymbol: 'usNDX',
  eastmoneySecId: '100.NDX', yahooSymbol: '^NDX', isEtf: false
});
assertEqual('Global Index Secid: 100.KS11', parseTicker('100.KS11'), {
  raw: '100.KS11', market: 'KR', symbol: 'KS11', prefixedSymbol: 'krKS11',
  eastmoneySecId: '100.KS11', yahooSymbol: '^KS11', isEtf: false
});

// 3. Yahoo Caret Symbols Tests
console.log('\n--- 3. Yahoo Caret Symbols Tests ---');
assertEqual('Caret Symbol: ^N225', parseTicker('^N225'), {
  raw: '^N225', market: 'JP', symbol: 'N225', prefixedSymbol: 'jpN225',
  eastmoneySecId: '100.N225', yahooSymbol: '^N225', isEtf: false
});
assertEqual('Caret Symbol: ^HSI', parseTicker('^HSI'), {
  raw: '^HSI', market: 'HK', symbol: 'HSI', prefixedSymbol: 'hkHSI',
  eastmoneySecId: '100.HSI', yahooSymbol: '^HSI', isEtf: false
});
assertEqual('Caret Symbol: ^NDX', parseTicker('^NDX'), {
  raw: '^NDX', market: 'US', symbol: 'NDX', prefixedSymbol: 'usNDX',
  eastmoneySecId: '100.NDX', yahooSymbol: '^NDX', isEtf: false
});
assertEqual('Caret Symbol: ^KS11', parseTicker('^KS11'), {
  raw: '^KS11', market: 'KR', symbol: 'KS11', prefixedSymbol: 'krKS11',
  eastmoneySecId: '100.KS11', yahooSymbol: '^KS11', isEtf: false
});

// 4. Bare 4-Digit Stock Codes Tests
console.log('\n--- 4. Bare 4-Digit Stock Codes Tests ---');
assertEqual('Bare 4-digit HK: 0700', parseTicker('0700'), {
  raw: '0700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});
assertEqual('Bare 4-digit JP: 9984', parseTicker('9984'), {
  raw: '9984', market: 'JP', symbol: '9984', prefixedSymbol: 'jp9984',
  eastmoneySecId: '105.9984', yahooSymbol: '9984.T', isEtf: false
});
assertEqual('Bare 4-digit JP: 7203', parseTicker('7203'), {
  raw: '7203', market: 'JP', symbol: '7203', prefixedSymbol: 'jp7203',
  eastmoneySecId: '105.7203', yahooSymbol: '7203.T', isEtf: false
});
assertEqual('Bare 4-digit TW: 2330', parseTicker('2330'), {
  raw: '2330', market: 'TW', symbol: '2330', prefixedSymbol: 'tw2330',
  eastmoneySecId: '128.2330', yahooSymbol: '2330.TW', isEtf: false
});

// 5. Dotted Market Prefixes (US.AAPL, HK.00700)
console.log('\n--- 5. Dotted Market Prefixes Tests ---');
assertEqual('Dotted Prefix US: US.AAPL', parseTicker('US.AAPL'), {
  raw: 'US.AAPL', market: 'US', symbol: 'AAPL', prefixedSymbol: 'usAAPL',
  eastmoneySecId: '105.AAPL', yahooSymbol: 'AAPL', isEtf: false
});
assertEqual('Dotted Prefix HK: HK.00700', parseTicker('HK.00700'), {
  raw: 'HK.00700', market: 'HK', symbol: '00700', prefixedSymbol: 'hk00700',
  eastmoneySecId: '116.00700', yahooSymbol: '0700.HK', isEtf: false
});

// 6. Input Sanitization & Whitespace Handling
console.log('\n--- 6. Input Sanitization & Whitespace Handling ---');
assertEqual('Empty string ""', parseTicker(''), {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
assertEqual('Whitespace string "   "', parseTicker('   '), {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
assertEqual('null input', parseTicker(null), {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
assertEqual('undefined input', parseTicker(undefined), {
  raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false
});
assertEqual('Padded input "  600519.SS  "', parseTicker('  600519.SS  '), {
  raw: '600519.SS', market: 'SH', symbol: '600519', prefixedSymbol: 'sh600519',
  eastmoneySecId: '1.600519', yahooSymbol: '600519.SS', isEtf: false
});

// 7. Edge Function Parameter Normalization Verification
console.log('\n--- 7. Edge Function Integration Tests ---');
async function testQuoteNormalization() {
  try {
    // Test quote.ts handles 'secids=600519.SS,0700.HK' correctly
    const req = new Request('https://localhost/api/quote?secids=600519.SS,0700.HK');
    const res = await quoteHandler({ request: req });
    const json = await res.json();
    const isOk = res.status === 200 && json.rc === 0 && Array.isArray(json.data?.diff);
    assertEqual('quote.ts handles secids=600519.SS,0700.HK parameter normalization', isOk, true);
  } catch (e) {
    assertEqual('quote.ts parameter normalization', false, true);
  }
}

async function testKlineNormalization() {
  try {
    // Test kline.ts handles 'secid=600519.SS' correctly
    const req = new Request('https://localhost/api/kline?secid=600519.SS');
    const res = await klineHandler({ request: req });
    const json = await res.json();
    const isOk = res.status === 200 && json.rc === 0;
    assertEqual('kline.ts handles secid=600519.SS parameter normalization', isOk, true);
  } catch (e) {
    assertEqual('kline.ts parameter normalization', false, true);
  }
}

await testQuoteNormalization();
await testKlineNormalization();

console.log('\n=====================================================');
console.log(` RESULTS: ${passCount} PASSED, ${failCount} FAILED out of ${passCount + failCount} tests`);
console.log('=====================================================\n');

if (failCount > 0) {
  console.error('SUMMARY: FAILURES DETECTED');
  process.exit(1);
} else {
  console.log('SUMMARY: ALL TESTS PASSED SUCCESSFULLY');
}
