// functions/api/quote.ts
// 全球多源个股/指数实时行情 Edge API (支持 EastMoney -> Yahoo Finance -> Free Fallback)
import { parseTicker } from '../../src/utils/ticker.js';

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const rawParam = url.searchParams.get('secids') || url.searchParams.get('secid') || url.searchParams.get('code') || '1.600519,0.000001,0.300750';
  const rawList = rawParam.split(',').map(s => s.trim()).filter(Boolean);
  const parsedItems = rawList.map(item => parseTicker(item));
  const secidList = parsedItems.map(item => item.eastmoneySecId);
  const fields = 'f2,f3,f4,f5,f6,f9,f12,f14,f15,f16,f17,f18,f20,f21,f23,f127';
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';
  const targetUrl = `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${encodeURIComponent(secidList.join(','))}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;

  // 1. 尝试主数据源：东方财富 (EastMoney Push API)
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (res.ok) {
      const data = await res.json() as any;
      if (data?.data?.diff && Array.isArray(data.data.diff) && data.data.diff.length > 0) {
        return Response.json(data, {
          headers: {
            'Cache-Control': 'max-age=5',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }
    }
    console.warn('[Quote Edge] EastMoney API returned empty/non-200, attempting Yahoo Fallback...');
  } catch (err: any) {
    console.warn('[Quote Edge] EastMoney fetch failed:', err.message);
  }

  // 2. 次级降级数据源：Yahoo Finance API Fallback
  try {
    const yahooSymbols = parsedItems.map(item => item.yahooSymbol);
    const yahooUrl = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(yahooSymbols.join(','))}`;

    const yahooRes = await fetch(yahooUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (yahooRes.ok) {
      const yahooJson = await yahooRes.json() as any;
      const resultList = yahooJson?.quoteResponse?.result || [];

      if (Array.isArray(resultList) && resultList.length > 0) {
        const convertedDiff = parsedItems.map((item) => {
          const expectedYahoo = item.yahooSymbol;
          const yQuote = resultList.find((resItem: any) =>
            resItem.symbol === expectedYahoo ||
            resItem.symbol.toUpperCase() === expectedYahoo.toUpperCase() ||
            item.eastmoneySecId.includes(resItem.symbol)
          ) || {};

          const cleanSymbol = item.symbol;

          return {
            f2: yQuote.regularMarketPrice ?? 0,
            f3: yQuote.regularMarketChangePercent ?? 0,
            f4: yQuote.regularMarketChange ?? 0,
            f5: yQuote.regularMarketVolume ?? 0,
            f6: (yQuote.regularMarketVolume ?? 0) * (yQuote.regularMarketPrice ?? 0),
            f12: cleanSymbol,
            f14: yQuote.shortName || yQuote.longName || cleanSymbol,
            f15: yQuote.regularMarketDayHigh ?? 0,
            f16: yQuote.regularMarketDayLow ?? 0,
            f17: yQuote.regularMarketOpen ?? 0,
            f18: yQuote.regularMarketPreviousClose ?? 0,
            f20: yQuote.marketCap ?? 0,
            secid: item.eastmoneySecId,
            _source: 'yahoo_fallback',
          };
        });

        return Response.json({
          rc: 0,
          rt: 4,
          source: 'yahoo_fallback',
          data: { total: convertedDiff.length, diff: convertedDiff }
        }, {
          headers: { 'Cache-Control': 'max-age=5', 'Access-Control-Allow-Origin': '*' }
        });
      }
    }
  } catch (yErr: any) {
    console.warn('[Quote Edge] Yahoo Finance Fallback failed:', yErr.message);
  }

  // 3. 终极兜底：零报错数据包装 (保证前端不会崩屏)
  return Response.json({
    rc: 0,
    source: 'empty_fallback',
    fallback: true,
    data: {
      total: parsedItems.length,
      diff: parsedItems.map(item => {
        const cleanSymbol = item.symbol;
        return {
          f2: 0, f3: 0, f4: 0, f5: 0, f6: 0, f12: cleanSymbol,
          f14: cleanSymbol, f15: 0, f16: 0, f17: 0, f18: 0, f20: 0, secid: item.eastmoneySecId
        };
      })
    }
  }, { headers: { 'Cache-Control': 'max-age=5', 'Access-Control-Allow-Origin': '*' } });
};

function convertSecidToYahooSymbol(secid: string): string {
  if (!secid) return '';
  return parseTicker(secid).yahooSymbol;
}
