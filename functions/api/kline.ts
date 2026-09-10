// functions/api/kline.ts
// K 线走势多源高可用 Edge API (EastMoney -> Sina/Tencent A股高可用 -> Yahoo Finance 海外降级)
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
  const isAStock = ['SH', 'SZ', 'BJ'].includes(norm.market);

  // 1. 优先尝试主数据源：EastMoney Push API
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
      if (data?.data?.klines && Array.isArray(data.data.klines) && data.data.klines.length > 5) {
        return Response.json(data, {
          headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' },
        });
      }
    }
    console.warn('[Kline Edge] EastMoney API non-200 or insufficient klines, trying secondary sources...');
  } catch (err: any) {
    console.warn('[Kline Edge] EastMoney fetch failed:', err.message);
  }

  // 2. A 股 / 国内指数次级高可用数据源：新浪财经 K 线 API (海外节点极速免封锁，完美支持创业板指、科创50等)
  if (isAStock) {
    try {
      const sinaPrefix = norm.market === 'SH' ? 'sh' : 'sz';
      const sinaSymbol = `${sinaPrefix}${cleanCode}`;
      const sinaScale = klt === '102' ? '1200' : (klt === '103' ? '4800' : '240');
      const sinaUrl = `https://quotes.sina.cn/cn/api/jsonp_v2.php/var%20_kline=/CN_MarketDataService.getKLineData?symbol=${sinaSymbol}&scale=${sinaScale}&ma=no&datalen=${lmt}`;

      const sRes = await fetch(sinaUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
          'Referer': 'https://finance.sina.com.cn/',
        },
      });

      if (sRes.ok) {
        const text = await sRes.text();
        const match = text.match(/\((.*)\)/);
        if (match) {
          const rawArr = JSON.parse(match[1]);
          if (Array.isArray(rawArr) && rawArr.length > 5) {
            const klinesStrArray: string[] = [];
            for (let i = 0; i < rawArr.length; i++) {
              const item = rawArr[i];
              const dateStr = item.day;
              const open = parseFloat(item.open).toFixed(2);
              const high = parseFloat(item.high).toFixed(2);
              const low = parseFloat(item.low).toFixed(2);
              const close = parseFloat(item.close).toFixed(2);
              const volume = parseFloat(item.volume) || 0;
              const amount = (volume * parseFloat(item.close)).toFixed(0);

              const prevClose = i > 0 ? parseFloat(rawArr[i - 1].close) : parseFloat(item.open);
              const changePct = prevClose > 0 ? (((parseFloat(item.close) - prevClose) / prevClose) * 100).toFixed(2) : '0.00';
              const changeAmt = (parseFloat(item.close) - prevClose).toFixed(2);

              klinesStrArray.push(`${dateStr},${open},${close},${high},${low},${volume},${amount},0.00,${changePct},${changeAmt},0.00`);
            }

            return Response.json({
              rc: 0,
              source: 'sina_fallback',
              data: {
                code: cleanCode,
                market: norm.market === 'SH' ? 1 : 0,
                name: cleanCode,
                klines: klinesStrArray,
              },
            }, {
              headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' },
            });
          }
        }
      }
    } catch (sinaErr: any) {
      console.warn('[Kline Edge] Sina KLine fallback failed:', sinaErr.message);
    }
  }

  // 3. 海外标的 / ETF 降级数据源：Yahoo Finance Chart API
  try {
    const yahooSymbol = norm.yahooSymbol;
    const range = klt === '102' ? '2y' : (klt === '103' ? '5y' : '1y');
    const interval = klt === '102' ? '1wk' : (klt === '103' ? '1mo' : '1d');
    const yChartUrl = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(yahooSymbol)}?range=${range}&interval=${interval}`;

    const yRes = await fetch(yChartUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    });

    if (yRes.ok) {
      const yData = await yRes.json() as any;
      const result = yData?.chart?.result?.[0];
      if (result && Array.isArray(result.timestamp) && result.timestamp.length >= 5 && result.indicators?.quote?.[0]) {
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

          klinesStrArray.push(`${dateStr},${open},${close},${high},${low},${volume},${amount},0.00,${changePct},${changeAmt},${turnoverRate}`);
        }

        if (klinesStrArray.length > 5) {
          return Response.json({
            rc: 0,
            source: 'yahoo_fallback',
            data: {
              code: cleanCode,
              market: 1,
              name: result.meta?.shortName || cleanCode,
              klines: klinesStrArray,
            },
          }, { headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' } });
        }
      }
    }
  } catch (yErr: any) {
    console.warn('[Kline Edge] Yahoo Chart Fallback failed:', yErr.message);
  }

  // 4. 终极优雅降级 (无报错空 K线)
  return Response.json({
    rc: 0,
    source: 'empty_fallback',
    fallback: true,
    data: { code: cleanCode, klines: [] },
  }, { headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' } });
};
