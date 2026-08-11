// functions/api/kline.ts
// K 线走势多源 Fallback Edge API (EastMoney -> Yahoo Finance Chart API -> Free Fallback)
import { parseTicker } from '../../src/utils/ticker.js';

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const rawSecid = url.searchParams.get('secid') || url.searchParams.get('code') || '1.000001';
  const norm = parseTicker(rawSecid);
  const secid = norm.eastmoneySecId;
  const cleanCode = norm.symbol;
  const klt = url.searchParams.get('klt') || '101'; // 101: 日K, 102: 周K, 103: 月K
  const lmt = url.searchParams.get('lmt') || '300';
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';

  // 1. 尝试 EastMoney API
  try {
    const fields1 = 'f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13';
    const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61';
    const targetUrl = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&klt=${klt}&fqt=1&beg=20200101&end=20500101&lmt=${lmt}&fields1=${fields1}&fields2=${fields2}&ut=${ut}`;

    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (res.ok) {
      const data = await res.json() as any;
      if (data?.data?.klines && Array.isArray(data.data.klines) && data.data.klines.length > 0) {
        return Response.json(data, {
          headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' },
        });
      }
    }
    console.warn('[Kline Edge] EastMoney API non-200 or empty klines, trying Yahoo Chart Fallback...');
  } catch (err: any) {
    console.warn('[Kline Edge] EastMoney fetch failed:', err.message);
  }

  // 2. 次级降级数据源：Yahoo Finance Chart API
  try {
    const yahooSymbol = norm.yahooSymbol;
    const range = klt === '102' ? '2y' : (klt === '103' ? '5y' : '1y');
    const interval = klt === '102' ? '1wk' : (klt === '103' ? '1mo' : '1d');
    const yChartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=${range}&interval=${interval}`;

    const yRes = await fetch(yChartUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
    });

    if (yRes.ok) {
      const yData = await yRes.json() as any;
      const result = yData?.chart?.result?.[0];
      if (result && result.timestamp && result.indicators?.quote?.[0]) {
        const timestamps = result.timestamp;
        const quote = result.indicators.quote[0];
        const klinesStrArray: string[] = [];

        for (let i = 0; i < timestamps.length; i++) {
          if (quote.close[i] == null || quote.open[i] == null) continue;

          const dateStr = new Date(timestamps[i] * 1000).toISOString().split('T')[0];
          const openNum = quote.open[i];
          const closeNum = quote.close[i];
          const highNum = quote.high[i] ?? Math.max(openNum, closeNum);
          const lowNum = quote.low[i] ?? Math.min(openNum, closeNum);
          const volume = quote.volume[i] ?? 0;
          const amount = (volume * closeNum).toFixed(0);

          const prevClose = (i > 0 && quote.close[i - 1] != null) ? quote.close[i - 1] : openNum;
          const changeAmtNum = closeNum - prevClose;
          const changePctNum = prevClose !== 0 ? (changeAmtNum / prevClose) * 100 : 0;

          const open = openNum.toFixed(2);
          const close = closeNum.toFixed(2);
          const high = highNum.toFixed(2);
          const low = lowNum.toFixed(2);
          const changePct = changePctNum.toFixed(2);
          const changeAmt = changeAmtNum.toFixed(2);
          const turnoverRate = '0.00';

          // 东财 klines 数据格式："时间,开盘,收盘,最高,最低,成交量,成交额,振幅,涨跌幅,涨跌额,换手率"
          klinesStrArray.push(`${dateStr},${open},${close},${high},${low},${volume},${amount},0.00,${changePct},${changeAmt},${turnoverRate}`);
        }

        return Response.json({
          rc: 0,
          source: 'yahoo_fallback',
          data: {
            code: cleanCode,
            market: 1,
            name: result.meta?.shortName || cleanCode,
            klines: klinesStrArray
          }
        }, { headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' } });
      }
    }
  } catch (yErr: any) {
    console.warn('[Kline Edge] Yahoo Chart Fallback failed:', yErr.message);
  }

  // 3. 终极优雅降级 (无报错空 K线)
  return Response.json({
    rc: 0,
    source: 'empty_fallback',
    fallback: true,
    data: { code: cleanCode, klines: [] }
  }, { headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' } });
};

function convertSecidToYahooSymbol(secid: string): string {
  if (!secid) return '';
  return parseTicker(secid).yahooSymbol;
}
