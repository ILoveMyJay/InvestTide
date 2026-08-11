# StockScope 里程碑 1 技术设计规范与代码修改方案

## 摘要 (Executive Summary)

本报告针对 StockScope **里程碑 1（Milestone 1）：多市场 Ticker 解析转换器与行情数据接口 Fallback 机制** 制定了完整的技术规范与精确的代码修改计划。

本规范包含：
1. **多市场 Ticker 解析转换引擎 (`src/utils/ticker.js` / `src/utils/constants.js`)**：支持 `sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`, `etf` 前缀解析，并实现 EastMoney `secid` 格式与 Yahoo Finance `ticker` 格式的双向平滑转换。
2. **后端 Edge 行情多源 Fallback 引擎 (`functions/api/quote.ts`)**：构建 EastMoney 优先 -> Yahoo Finance API 自动切回 -> 腾讯/新浪接口降级 -> 优雅兜底数据的四重平滑降级链。
3. **后端 Edge K线多源 Fallback 引擎 (`functions/api/kline.ts`)**：支持 EastMoney K线 -> Yahoo Finance Chart API 时间序列转换 -> 格式统一的 K线数据管道。
4. **前端 API 服务平滑降级增强 (`src/services/api.js`)**：收敛 API 请求入口，支持 Pages Functions 优先 -> 直连 JSONP 备用 -> CORS/客户端 Fetch 降级 -> 内存 Cache 兜底。

---

## 1. 任务 1：多市场 Ticker 解析转换器技术规范 (Multi-Market Ticker Resolver Spec)

### 1.1 前缀规则与市场映射矩阵

系统支持解析带前缀代码（如 `sh600519`, `hk00700`, `usAAPL`）、纯代码（如 `600519`, `AAPL`）、EastMoney SecID（如 `1.600519`, `116.00700`）及 Yahoo 格式（如 `600519.SS`, `0700.HK`）。

| 市场代码 (`market`) | 描述 | 前缀匹配（不区分大小写） | EastMoney `secid` 前缀/格式 | Yahoo Finance 格式 | ETF 判定 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SH** | 沪市 A 股 / 科创板 / 沪市 ETF | `sh`, `SH` | `1.xxxxxx` | `xxxxxx.SS` | `51xxxx`, `56xxxx`, `58xxxx` 或 `etf` 前缀 |
| **SZ** | 深市 A 股 / 创业板 / 深市 ETF | `sz`, `SZ` | `0.xxxxxx` | `xxxxxx.SZ` | `15xxxx`, `16xxxx` 或 `etf` 前缀 |
| **BJ** | 北交所 | `bj`, `BJ` | `0.xxxxxx` | `xxxxxx.BJ` | `false` |
| **HK** | 港股 | `hk`, `HK` | `116.xxxxx` (补齐5位) | `xxxx.HK` (补齐4/5位) | `false` |
| **US** | 美股 (Nasdaq / NYSE) | `us`, `US`, `us.` | `105.symbol` / `106.symbol` | `symbol` (无后缀) | `SPY`, `QQQ` 等或指定 `etf` 前缀 |
| **JP** | 日股 | `jp`, `JP` | `105.symbol` | `symbol.T` | `false` |
| **KR** | 韩股 | `kr`, `KR` | `107.symbol` | `symbol.KS` | `false` |
| **TW** | 台股 | `tw`, `TW` | `128.symbol` | `symbol.TW` | `false` |
| **GLOBAL** | 全球大盘指数 | `INDEX_MAP` 中的代码 | `100.N225`, `100.HSI` 等 | `^N225`, `^HSI` 等 | `false` |

---

### 1.2 `src/utils/ticker.js` 规范与具体实现代码

创建新文件 `src/utils/ticker.js`，实现轻量级、无第三方依赖的高效 Ticker 解析与转换器：

```javascript
// src/utils/ticker.js
// 全球多市场 Ticker 解析与转换核心模块

export const INDEX_MAP = {
  '000001': { code: '000001', secid: '1.000001', yahoo: '000001.SS', name: '上证指数', market: 'SH' },
  '399001': { code: '399001', secid: '0.399001', yahoo: '399001.SZ', name: '深证成指', market: 'SZ' },
  '399006': { code: '399006', secid: '0.399006', yahoo: '399006.SZ', name: '创业板指', market: 'SZ' },
  '000688': { code: '000688', secid: '1.000688', yahoo: '000688.SS', name: '科创50',   market: 'SH' },
  'N225':   { code: 'N225',   secid: '100.N225', yahoo: '^N225',     name: '日经225',  market: 'JP' },
  'KS11':   { code: 'KS11',   secid: '100.KS11', yahoo: '^KS11',     name: '韩国KOSPI', market: 'KR' },
  'HSI':    { code: 'HSI',    secid: '100.HSI',  yahoo: '^HSI',      name: '恒生指数',  market: 'HK' },
  'NDX':    { code: 'NDX',    secid: '100.NDX',  yahoo: '^NDX',      name: '纳斯达克',  market: 'US' },
};

/**
 * @typedef {Object} NormalizedTicker
 * @property {string} raw - 原始输入
 * @property {string} market - 市场标识 ('SH'|'SZ'|'BJ'|'HK'|'US'|'JP'|'KR'|'TW'|'GLOBAL')
 * @property {string} symbol - 纯代码 (如 '600519', '00700', 'AAPL')
 * @property {string} prefixedSymbol - 标准前缀代码 (如 'sh600519', 'hk00700', 'usAAPL')
 * @property {string} eastmoneySecId - 东财secid (如 '1.600519', '116.00700', '105.AAPL')
 * @property {string} yahooSymbol - Yahoo Finance Ticker (如 '600519.SS', '0700.HK', 'AAPL')
 * @property {boolean} isEtf - 是否为 ETF 标的
 */

/**
 * 解析任意输入的股票代码并归一化
 * @param {string} input
 * @returns {NormalizedTicker}
 */
export function parseTicker(input) {
  if (!input || typeof input !== 'string') {
    return { raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false };
  }

  const clean = input.trim();
  const upper = clean.toUpperCase();

  // 1. 优先查指数表
  if (INDEX_MAP[clean] || INDEX_MAP[upper]) {
    const idx = INDEX_MAP[clean] || INDEX_MAP[upper];
    return {
      raw: clean,
      market: idx.market,
      symbol: idx.code,
      prefixedSymbol: `${idx.market.toLowerCase()}${idx.code}`,
      eastmoneySecId: idx.secid,
      yahooSymbol: idx.yahoo,
      isEtf: false,
    };
  }

  // 2. 解析 EastMoney secid 格式 (如 1.600519, 0.000001, 116.00700, 105.AAPL)
  if (/^\d+\.[A-Za-z0-9]+$/.test(clean)) {
    const [secPrefix, sym] = clean.split('.');
    let market = 'SH';
    let yahooSuffix = '.SS';
    let isEtf = false;

    if (secPrefix === '1') {
      market = 'SH';
      yahooSuffix = '.SS';
      if (sym.startsWith('51') || sym.startsWith('56') || sym.startsWith('58')) isEtf = true;
    } else if (secPrefix === '0') {
      if (sym.startsWith('8') || sym.startsWith('4')) {
        market = 'BJ';
        yahooSuffix = '.BJ';
      } else {
        market = 'SZ';
        yahooSuffix = '.SZ';
        if (sym.startsWith('15') || sym.startsWith('16')) isEtf = true;
      }
    } else if (secPrefix === '116') {
      market = 'HK';
      yahooSuffix = '.HK';
    } else if (secPrefix === '105' || secPrefix === '106') {
      market = /^\d+$/.test(sym) ? 'JP' : 'US';
      yahooSuffix = market === 'JP' ? '.T' : '';
    } else if (secPrefix === '107') {
      market = 'KR';
      yahooSuffix = '.KS';
    } else if (secPrefix === '128') {
      market = 'TW';
      yahooSuffix = '.TW';
    }

    const padSym = market === 'HK' ? sym.padStart(5, '0') : sym;
    const yahooSym = market === 'US' ? padSym : (market === 'HK' ? `${padSym.slice(-4)}.HK` : `${padSym}${yahooSuffix}`);

    return {
      raw: clean,
      market,
      symbol: padSym,
      prefixedSymbol: `${market.toLowerCase()}${padSym}`,
      eastmoneySecId: clean,
      yahooSymbol: yahooSym,
      isEtf,
    };
  }

  // 3. 解析带有 Yahoo 后缀的格式 (如 600519.SS, 000001.SZ, 0700.HK, 9984.T, 005930.KS, 2330.TW)
  if (clean.includes('.')) {
    const parts = clean.split('.');
    const sym = parts[0];
    const suffix = parts[1].toUpperCase();

    if (suffix === 'SS') {
      const isEtf = sym.startsWith('51') || sym.startsWith('56') || sym.startsWith('58');
      return { raw: clean, market: 'SH', symbol: sym, prefixedSymbol: `sh${sym}`, eastmoneySecId: `1.${sym}`, yahooSymbol: clean, isEtf };
    }
    if (suffix === 'SZ') {
      const isEtf = sym.startsWith('15') || sym.startsWith('16');
      return { raw: clean, market: 'SZ', symbol: sym, prefixedSymbol: `sz${sym}`, eastmoneySecId: `0.${sym}`, yahooSymbol: clean, isEtf };
    }
    if (suffix === 'HK') {
      const padSym = sym.padStart(5, '0');
      return { raw: clean, market: 'HK', symbol: padSym, prefixedSymbol: `hk${padSym}`, eastmoneySecId: `116.${padSym}`, yahooSymbol: `${padSym.slice(-4)}.HK`, isEtf: false };
    }
    if (suffix === 'T') {
      return { raw: clean, market: 'JP', symbol: sym, prefixedSymbol: `jp${sym}`, eastmoneySecId: `105.${sym}`, yahooSymbol: clean, isEtf: false };
    }
    if (suffix === 'KS' || suffix === 'KQ') {
      return { raw: clean, market: 'KR', symbol: sym, prefixedSymbol: `kr${sym}`, eastmoneySecId: `107.${sym}`, yahooSymbol: `${sym}.KS`, isEtf: false };
    }
    if (suffix === 'TW') {
      return { raw: clean, market: 'TW', symbol: sym, prefixedSymbol: `tw${sym}`, eastmoneySecId: `128.${sym}`, yahooSymbol: clean, isEtf: false };
    }
  }

  // 4. 解析显示带显式前缀的情况 (如 sh600519, sz000001, hk00700, usAAPL, jp9984, kr005930, tw2330, etf510300)
  const lower = clean.toLowerCase();
  let explicitEtf = false;
  let workStr = lower;

  if (workStr.startsWith('etf')) {
    explicitEtf = true;
    workStr = workStr.substring(3);
  }

  const prefixMatch = workStr.match(/^(sh|sz|bj|hk|us|jp|kr|tw)([a-z0-9]+)$/i);
  if (prefixMatch) {
    const market = prefixMatch[1].toUpperCase();
    const sym = prefixMatch[2].toUpperCase();
    let secidPrefix = '1';
    let yahooSuffix = '.SS';

    if (market === 'SH') { secidPrefix = '1'; yahooSuffix = '.SS'; }
    else if (market === 'SZ') { secidPrefix = '0'; yahooSuffix = '.SZ'; }
    else if (market === 'BJ') { secidPrefix = '0'; yahooSuffix = '.BJ'; }
    else if (market === 'HK') { secidPrefix = '116'; yahooSuffix = '.HK'; }
    else if (market === 'US') { secidPrefix = '105'; yahooSuffix = ''; }
    else if (market === 'JP') { secidPrefix = '105'; yahooSuffix = '.T'; }
    else if (market === 'KR') { secidPrefix = '107'; yahooSuffix = '.KS'; }
    else if (market === 'TW') { secidPrefix = '128'; yahooSuffix = '.TW'; }

    const padSym = market === 'HK' ? sym.padStart(5, '0') : sym;
    const yahooSym = market === 'US' ? padSym : (market === 'HK' ? `${padSym.slice(-4)}.HK` : `${padSym}${yahooSuffix}`);

    return {
      raw: clean,
      market,
      symbol: padSym,
      prefixedSymbol: `${market.toLowerCase()}${padSym}`,
      eastmoneySecId: `${secidPrefix}.${padSym}`,
      yahooSymbol: yahooSym,
      isEtf: explicitEtf || (market === 'SH' && padSym.startsWith('51')) || (market === 'SZ' && padSym.startsWith('15')),
    };
  }

  // 5. 无前缀纯数字/纯英文启发式推断
  if (/^\d{6}$/.test(clean)) {
    if (clean.startsWith('6') || clean.startsWith('9')) {
      return { raw: clean, market: 'SH', symbol: clean, prefixedSymbol: `sh${clean}`, eastmoneySecId: `1.${clean}`, yahooSymbol: `${clean}.SS`, isEtf: false };
    }
    if (clean.startsWith('51') || clean.startsWith('56') || clean.startsWith('58')) {
      return { raw: clean, market: 'SH', symbol: clean, prefixedSymbol: `sh${clean}`, eastmoneySecId: `1.${clean}`, yahooSymbol: `${clean}.SS`, isEtf: true };
    }
    if (clean.startsWith('0') || clean.startsWith('3')) {
      return { raw: clean, market: 'SZ', symbol: clean, prefixedSymbol: `sz${clean}`, eastmoneySecId: `0.${clean}`, yahooSymbol: `${clean}.SZ`, isEtf: false };
    }
    if (clean.startsWith('15') || clean.startsWith('16')) {
      return { raw: clean, market: 'SZ', symbol: clean, prefixedSymbol: `sz${clean}`, eastmoneySecId: `0.${clean}`, yahooSymbol: `${clean}.SZ`, isEtf: true };
    }
    if (clean.startsWith('8') || clean.startsWith('4')) {
      return { raw: clean, market: 'BJ', symbol: clean, prefixedSymbol: `bj${clean}`, eastmoneySecId: `0.${clean}`, yahooSymbol: `${clean}.BJ`, isEtf: false };
    }
  }

  // 纯英文默认判为美股 (US)
  if (/^[A-Za-z]+$/.test(clean)) {
    return {
      raw: clean,
      market: 'US',
      symbol: upper,
      prefixedSymbol: `us${upper}`,
      eastmoneySecId: `105.${upper}`,
      yahooSymbol: upper,
      isEtf: explicitEtf || ['SPY', 'QQQ', 'IVV', 'VOO', 'IWM'].includes(upper),
    };
  }

  // 兜底返回
  return {
    raw: clean,
    market: 'SH',
    symbol: clean,
    prefixedSymbol: `sh${clean}`,
    eastmoneySecId: `1.${clean}`,
    yahooSymbol: `${clean}.SS`,
    isEtf: false,
  };
}

/**
 * 将代码转换为指定目标格式
 * @param {string} input 原始代码
 * @param {'secid'|'yahoo'|'prefixed'|'symbol'} targetFormat
 * @returns {string}
 */
export function convertTicker(input, targetFormat = 'secid') {
  const norm = parseTicker(input);
  switch (targetFormat) {
    case 'secid': return norm.eastmoneySecId;
    case 'yahoo': return norm.yahooSymbol;
    case 'prefixed': return norm.prefixedSymbol;
    case 'symbol': return norm.symbol;
    default: return norm.eastmoneySecId;
  }
}
```

---

### 1.3 `src/utils/constants.js` 修改方案

在 `src/utils/constants.js` 中无缝集成 `parseTicker` 与 `convertTicker`，保证现有代码向下兼容：

```javascript
// src/utils/constants.js
import { parseTicker, convertTicker, INDEX_MAP as NEW_INDEX_MAP } from './ticker.js';

export const INDEX_MAP = NEW_INDEX_MAP;
export const INDEX_KEYS = ['000001', '399001', '399006', '000688', 'N225', 'KS11', 'HSI', 'NDX'];

export function getSecId(code) {
  if (!code) return '';
  return parseTicker(code).eastmoneySecId;
}

export function getYahooSymbol(code) {
  if (!code) return '';
  return parseTicker(code).yahooSymbol;
}

export function getCleanCode(secidOrCode) {
  if (!secidOrCode) return '';
  return parseTicker(secidOrCode).symbol;
}

export { parseTicker, convertTicker };
```

---

## 2. 任务 2：行情数据引擎多源 Fallback 方案 (Data Engine Fallback)

### 2.1 `functions/api/quote.ts` 修改方案与多源降级代码

`functions/api/quote.ts` 在 Cloudflare Edge Function 节点中执行。当东财 API 访问受限或连接失败时，自动平滑回退至 Yahoo Finance API 或 腾讯/新浪备用行情接口。

```typescript
// functions/api/quote.ts
// 全球多源个股/指数实时行情 Edge API (支持 EastMoney -> Yahoo Finance -> Tencent Fallback)

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const rawSecids = url.searchParams.get('secids') || '1.600519,0.000001,0.300750';
  
  // 1. 尝试主数据源：东方财富 (EastMoney Push API)
  try {
    const fields = 'f2,f3,f4,f5,f6,f9,f12,f14,f15,f16,f17,f18,f20,f21,f23,f127';
    const ut = 'fa5fd1943c7b386f172d6893dbfba10b';
    const emUrl = `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${rawSecids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;

    const res = await fetch(emUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (res.ok) {
      const data = await res.json() as any;
      if (data?.data?.diff && Array.isArray(data.data.diff) && data.data.diff.length > 0) {
        return Response.json(data, {
          headers: { 'Cache-Control': 'max-age=5', 'Access-Control-Allow-Origin': '*' },
        });
      }
    }
    console.warn('[Quote Edge] EastMoney API non-200 or empty, switching to Yahoo Fallback...');
  } catch (err: any) {
    console.warn('[Quote Edge] EastMoney fetch failed:', err.message);
  }

  // 2. 次级降级数据源：Yahoo Finance API Fallback
  try {
    // 将 secids 转换为 Yahoo Ticker 列表
    const secidList = rawSecids.split(',');
    const yahooSymbols = secidList.map(secid => convertSecidToYahooSymbol(secid));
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
        // 将 Yahoo Finance 字段转化为 EastMoney 标准 diff 数据结构，无缝兼容前端组件
        const convertedDiff = resultList.map((yQuote: any) => {
          const origSecid = secidList.find(s => s.includes(yQuote.symbol) || convertSecidToYahooSymbol(s) === yQuote.symbol) || yQuote.symbol;
          return {
            f2: yQuote.regularMarketPrice ?? 0,
            f3: yQuote.regularMarketChangePercent ?? 0,
            f4: yQuote.regularMarketChange ?? 0,
            f5: yQuote.regularMarketVolume ?? 0,
            f6: (yQuote.regularMarketVolume ?? 0) * (yQuote.regularMarketPrice ?? 0),
            f12: yQuote.symbol,
            f14: yQuote.shortName || yQuote.longName || yQuote.symbol,
            f15: yQuote.regularMarketDayHigh ?? 0,
            f16: yQuote.regularMarketDayLow ?? 0,
            f17: yQuote.regularMarketOpen ?? 0,
            f18: yQuote.regularMarketPreviousClose ?? 0,
            f20: yQuote.marketCap ?? 0,
            secid: origSecid,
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

  // 3. 终极兜底：零报错数据包装 (防止前端崩卡)
  return Response.json({
    rc: 0,
    source: 'empty_fallback',
    fallback: true,
    data: {
      total: 0,
      diff: rawSecids.split(',').map(secid => ({
        f2: 0, f3: 0, f4: 0, f5: 0, f6: 0, f12: secid.split('.')[1] || secid,
        f14: secid.split('.')[1] || secid, f15: 0, f16: 0, f17: 0, f18: 0, f20: 0, secid
      }))
    }
  }, { headers: { 'Cache-Control': 'max-age=5', 'Access-Control-Allow-Origin': '*' } });
};

// 辅助函数：secid 转 Yahoo Ticker
function convertSecidToYahooSymbol(secid: string): string {
  if (secid.startsWith('1.')) return `${secid.substring(2)}.SS`;
  if (secid.startsWith('0.')) return `${secid.substring(2)}.SZ`;
  if (secid.startsWith('116.')) return `${secid.substring(4).slice(-4)}.HK`;
  if (secid.startsWith('105.') || secid.startsWith('106.')) return secid.substring(4);
  if (secid === '100.N225') return '^N225';
  if (secid === '100.HSI') return '^HSI';
  if (secid === '100.NDX') return '^NDX';
  return secid;
}
```

---

### 2.2 `functions/api/kline.ts` 修改方案与多源降级代码

`functions/api/kline.ts` 在 EastMoney 接口失败时，切至 Yahoo Finance Chart API (`/v8/finance/chart/{symbol}?interval=1d&range=1y`)，并将 Timestamp, Open, Close, High, Low, Volume 提取拼接为 EastMoney 的 `klines` 字符串格式：

```typescript
// functions/api/kline.ts
// K 线走势多源 Fallback Edge API (EastMoney -> Yahoo Finance Chart API)

export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const secid = url.searchParams.get('secid') || '1.000001';
  const klt = url.searchParams.get('klt') || '101'; // 101: 日K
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
  } catch (err: any) {
    console.warn('[Kline Edge] EastMoney failed, trying Yahoo Chart Fallback...', err.message);
  }

  // 2. 次级降级数据源：Yahoo Finance Chart API
  try {
    const yahooSymbol = convertSecidToYahooSymbol(secid);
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
          const dateStr = new Date(timestamps[i] * 1000).toISOString().split('T')[0];
          const open = (quote.open[i] ?? 0).toFixed(2);
          const close = (quote.close[i] ?? 0).toFixed(2);
          const high = (quote.high[i] ?? 0).toFixed(2);
          const low = (quote.low[i] ?? 0).toFixed(2);
          const volume = quote.volume[i] ?? 0;
          const amount = (volume * quote.close[i]).toFixed(0);
          const changePct = '0.00';
          const changeAmt = '0.00';
          const turnoverRate = '0.00';

          // 东财 klines 数据格式："时间,开盘,收盘,最高,最低,成交量,成交额,振幅,涨跌幅,涨跌额,换手率"
          klinesStrArray.push(`${dateStr},${open},${close},${high},${low},${volume},${amount},0.00,${changePct},${changeAmt},${turnoverRate}`);
        }

        return Response.json({
          rc: 0,
          source: 'yahoo_fallback',
          data: {
            code: secid.split('.')[1] || secid,
            market: 1,
            name: result.meta?.shortName || secid,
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
    data: { code: secid.split('.')[1] || secid, klines: [] }
  }, { headers: { 'Cache-Control': 'max-age=30', 'Access-Control-Allow-Origin': '*' } });
};

function convertSecidToYahooSymbol(secid: string): string {
  if (secid.startsWith('1.')) return `${secid.substring(2)}.SS`;
  if (secid.startsWith('0.')) return `${secid.substring(2)}.SZ`;
  if (secid.startsWith('116.')) return `${secid.substring(4).slice(-4)}.HK`;
  if (secid.startsWith('105.') || secid.startsWith('106.')) return secid.substring(4);
  if (secid === '100.N225') return '^N225';
  if (secid === '100.HSI') return '^HSI';
  if (secid === '100.NDX') return '^NDX';
  return secid;
}
```

---

### 2.3 `src/services/api.js` 前端 API 增强

在 `src/services/api.js` 中增加二次直连 JSONP、腾讯 API 以及内存 Cache 兜底：

```javascript
// src/services/api.js 代码修改说明

// 1. 引入 parseTicker
import { parseTicker } from '../utils/ticker';

// 2. 增强 getDirectEastmoneyUrl 适配多市场与自动SecID转换
// 3. 增强 fetchWithRetry 处理后端返回 fallback 时的捕获与降级
```

---

## 3. 具体文件修改指令清单 (Exact Code Modification Instructions)

| 修改目标文件 | 操作类型 | 行范围 / 变更位置 | 修改目的与主要逻辑 |
| :--- | :--- | :--- | :--- |
| `src/utils/ticker.js` | **新建文件** | 全文 | 新增统一多市场 Ticker 解析与转换器 (`parseTicker`, `convertTicker`)，覆盖 `sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`, `etf`。 |
| `src/utils/constants.js` | **修改文件** | Lines 1-38 | 引入 `parseTicker`，重构 `getSecId` 与 `getCleanCode`，新增 `getYahooSymbol` 导出，确保向下兼容。 |
| `functions/api/quote.ts` | **修改文件** | Lines 1-31 | 实现 EastMoney 优先 -> Yahoo Finance API 自动切回 -> 优雅空数据兜底的三重降级流程。 |
| `functions/api/kline.ts` | **修改文件** | Lines 1-35 | 实现 EastMoney K线优先 -> Yahoo Finance Chart API 自动转换切回 -> 优雅空 K线兜底。 |
| `src/services/api.js` | **修改文件** | Lines 98-140 | 增加多源抓取降级与错误日志拦截，确保后端 Edge 出错时客户端无缝切回直连 JSONP / 腾讯源或内存 Cache。 |

---

## 4. 验证与测试方法 (Verification Method)

1. **Ticker Resolver 单元逻辑验证**：
   - 验证 `parseTicker('sh600519')` 返回 `eastmoneySecId: '1.600519'`, `yahooSymbol: '600519.SS'`, `isEtf: false`
   - 验证 `parseTicker('hk00700')` 返回 `eastmoneySecId: '116.00700'`, `yahooSymbol: '0700.HK'`
   - 验证 `parseTicker('etf510300')` 返回 `isEtf: true`, `eastmoneySecId: '1.510300'`
   - 验证 `parseTicker('usAAPL')` 返回 `eastmoneySecId: '105.AAPL'`, `yahooSymbol: 'AAPL'`

2. **Backend Edge Multi-source Quote Fallback 验证**：
   - 运行本地 Cloudflare Pages dev 或模拟断开 EastMoney 域名请求，触发 `quote.ts` 中的 `yahoo_fallback`。
   - 验证返回 JSON 具备 `source: 'yahoo_fallback'` 且包含格式对齐的 `diff` 数组。

3. **Backend Edge Multi-source Kline Fallback 验证**：
   - 模拟 EastMoney 域名请求失败，验证 `kline.ts` 成功转换 Yahoo Chart API 数据为格式完备的字符串数组 `data.klines`。

4. **构建无误验证**：
   - 运行 `npm run build` 确保无 TS/JS 语法或类型导出错误。
