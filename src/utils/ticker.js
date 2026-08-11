// src/utils/ticker.js
// 全球多市场 Ticker 解析与转换核心模块 (支持 sh, sz, bj, hk, us, jp, kr, tw, etf)

export const INDEX_MAP = {
  '000001': { code: '000001', secid: '1.000001', yahoo: '000001.SS', name: '上证指数', market: 'SH' },
  '399001': { code: '399001', secid: '0.399001', yahoo: '399001.SZ', name: '深证成指', market: 'SZ' },
  '399006': { code: '399006', secid: '0.399006', yahoo: '399006.SZ', name: '创业板指', market: 'SZ' },
  '000688': { code: '000688', secid: '1.000688', yahoo: '000688.SS', name: '科创50',   market: 'SH' },
  'N225':   { code: 'N225',   secid: '100.N225', yahoo: '^N225',     name: '日经225',  market: 'JP' },
  '^N225':  { code: 'N225',   secid: '100.N225', yahoo: '^N225',     name: '日经225',  market: 'JP' },
  'KS11':   { code: 'KS11',   secid: '100.KS11', yahoo: '^KS11',     name: '韩国KOSPI', market: 'KR' },
  '^KS11':  { code: 'KS11',   secid: '100.KS11', yahoo: '^KS11',     name: '韩国KOSPI', market: 'KR' },
  'HSI':    { code: 'HSI',    secid: '100.HSI',  yahoo: '^HSI',      name: '恒生指数',  market: 'HK' },
  '^HSI':   { code: 'HSI',    secid: '100.HSI',  yahoo: '^HSI',      name: '恒生指数',  market: 'HK' },
  'NDX':    { code: 'NDX',    secid: '100.NDX',  yahoo: '^NDX',      name: '纳斯达克',  market: 'US' },
  '^NDX':   { code: 'NDX',    secid: '100.NDX',  yahoo: '^NDX',      name: '纳斯达克',  market: 'US' },
};

export const POPULAR_ETFS = new Set(['SPY', 'QQQ', 'IVV', 'VOO', 'IWM', 'EFA', 'EEM', 'XLF', 'XLK', 'SMH', 'SOXX', 'KWEB', 'ARKK', 'TQQQ', 'SOXL', 'XLE']);

/**
 * @typedef {Object} NormalizedTicker
 * @property {string} raw - 原始输入
 * @property {string} market - 市场标识 ('SH'|'SZ'|'BJ'|'HK'|'US'|'JP'|'KR'|'TW')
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
  if (!clean) {
    return { raw: '', market: 'SH', symbol: '', prefixedSymbol: '', eastmoneySecId: '', yahooSymbol: '', isEtf: false };
  }

  const upper = clean.toUpperCase();

  // 1. 优先匹配指数全路径/代码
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

  // 2. 优先解析带有 Yahoo 后缀的格式 (如 600519.SS, 000001.SZ, 830001.BJ, 0700.HK, 9984.T, 005930.KS, 2330.TW)
  // 以及带点的 market 前缀格式 (如 US.AAPL, HK.00700)
  if (clean.includes('.')) {
    const parts = clean.split('.');
    const first = parts[0].toUpperCase();
    const second = parts[1].toUpperCase();

    // 检查二元格式 (Suffix vs Prefix)
    if (second === 'SS') {
      const isEtf = first.startsWith('51') || first.startsWith('56') || first.startsWith('58');
      return { raw: clean, market: 'SH', symbol: first, prefixedSymbol: `sh${first}`, eastmoneySecId: `1.${first}`, yahooSymbol: `${first}.SS`, isEtf };
    }
    if (second === 'SZ') {
      const isEtf = first.startsWith('15') || first.startsWith('16');
      return { raw: clean, market: 'SZ', symbol: first, prefixedSymbol: `sz${first}`, eastmoneySecId: `0.${first}`, yahooSymbol: `${first}.SZ`, isEtf };
    }
    if (second === 'BJ') {
      return { raw: clean, market: 'BJ', symbol: first, prefixedSymbol: `bj${first}`, eastmoneySecId: `0.${first}`, yahooSymbol: `${first}.BJ`, isEtf: false };
    }
    if (second === 'HK') {
      const padSym = first.padStart(5, '0');
      return { raw: clean, market: 'HK', symbol: padSym, prefixedSymbol: `hk${padSym}`, eastmoneySecId: `116.${padSym}`, yahooSymbol: `${padSym.slice(-4)}.HK`, isEtf: false };
    }
    if (second === 'T') {
      return { raw: clean, market: 'JP', symbol: first, prefixedSymbol: `jp${first}`, eastmoneySecId: `105.${first}`, yahooSymbol: `${first}.T`, isEtf: false };
    }
    if (second === 'KS' || second === 'KQ') {
      return { raw: clean, market: 'KR', symbol: first, prefixedSymbol: `kr${first}`, eastmoneySecId: `107.${first}`, yahooSymbol: `${first}.KS`, isEtf: false };
    }
    if (second === 'TW') {
      return { raw: clean, market: 'TW', symbol: first, prefixedSymbol: `tw${first}`, eastmoneySecId: `128.${first}`, yahooSymbol: `${first}.TW`, isEtf: false };
    }

    // 检查前缀带点格式 (如 US.AAPL, HK.00700, SH.600519)
    if (['US', 'HK', 'SH', 'SZ', 'BJ', 'JP', 'KR', 'TW'].includes(first)) {
      const m = first;
      let sym = second;
      let secPrefix = '105';
      let yahooSuffix = '';

      if (m === 'US') { secPrefix = '105'; yahooSuffix = ''; }
      else if (m === 'SH') { secPrefix = '1'; yahooSuffix = '.SS'; }
      else if (m === 'SZ') { secPrefix = '0'; yahooSuffix = '.SZ'; }
      else if (m === 'BJ') { secPrefix = '0'; yahooSuffix = '.BJ'; }
      else if (m === 'HK') { secPrefix = '116'; yahooSuffix = '.HK'; sym = sym.padStart(5, '0'); }
      else if (m === 'JP') { secPrefix = '105'; yahooSuffix = '.T'; }
      else if (m === 'KR') { secPrefix = '107'; yahooSuffix = '.KS'; }
      else if (m === 'TW') { secPrefix = '128'; yahooSuffix = '.TW'; }

      const yahooSym = m === 'US' ? sym : (m === 'HK' ? `${sym.slice(-4)}.HK` : `${sym}${yahooSuffix}`);
      return {
        raw: clean,
        market: m,
        symbol: sym,
        prefixedSymbol: `${m.toLowerCase()}${sym}`,
        eastmoneySecId: `${secPrefix}.${sym}`,
        yahooSymbol: yahooSym,
        isEtf: (m === 'US' && POPULAR_ETFS.has(sym)) || (m === 'SH' && (sym.startsWith('51') || sym.startsWith('56') || sym.startsWith('58'))),
      };
    }
  }

  // 3. 解析 EastMoney secid 格式 (严格匹配有效市场前缀 1, 0, 100, 105, 106, 107, 116, 128)
  if (/^(1|0|100|105|106|107|116|128)\.[A-Za-z0-9^]+$/.test(clean)) {
    const [secPrefix, sym] = clean.split('.');
    const symUpper = sym.toUpperCase();
    let market = 'SH';
    let yahooSuffix = '.SS';
    let isEtf = false;

    if (secPrefix === '100') {
      const idx = INDEX_MAP[symUpper] || INDEX_MAP[`^${symUpper}`];
      if (idx) {
        return {
          raw: clean,
          market: idx.market,
          symbol: idx.code,
          prefixedSymbol: `${idx.market.toLowerCase()}${idx.code}`,
          eastmoneySecId: clean,
          yahooSymbol: idx.yahoo,
          isEtf: false,
        };
      }
      return {
        raw: clean,
        market: 'US',
        symbol: symUpper,
        prefixedSymbol: `us${symUpper}`,
        eastmoneySecId: clean,
        yahooSymbol: `^${symUpper}`,
        isEtf: false,
      };
    } else if (secPrefix === '1') {
      market = 'SH';
      yahooSuffix = '.SS';
      if (symUpper.startsWith('51') || symUpper.startsWith('56') || symUpper.startsWith('58')) isEtf = true;
    } else if (secPrefix === '0') {
      if (symUpper.startsWith('8') || symUpper.startsWith('4') || symUpper.startsWith('92')) {
        market = 'BJ';
        yahooSuffix = '.BJ';
      } else {
        market = 'SZ';
        yahooSuffix = '.SZ';
        if (symUpper.startsWith('15') || symUpper.startsWith('16')) isEtf = true;
      }
    } else if (secPrefix === '116') {
      market = 'HK';
      yahooSuffix = '.HK';
    } else if (secPrefix === '105' || secPrefix === '106') {
      market = /^\d+$/.test(symUpper) ? 'JP' : 'US';
      yahooSuffix = market === 'JP' ? '.T' : '';
      if (POPULAR_ETFS.has(symUpper)) isEtf = true;
    } else if (secPrefix === '107') {
      market = 'KR';
      yahooSuffix = '.KS';
    } else if (secPrefix === '128') {
      market = 'TW';
      yahooSuffix = '.TW';
    }

    const padSym = market === 'HK' ? symUpper.padStart(5, '0') : symUpper;
    const yahooSym = market === 'US' ? padSym : (market === 'HK' ? `${padSym.slice(-4)}.HK` : `${padSym}${yahooSuffix}`);

    return {
      raw: clean,
      market,
      symbol: padSym,
      prefixedSymbol: `${market.toLowerCase()}${padSym}`,
      eastmoneySecId: `${secPrefix}.${padSym}`,
      yahooSymbol: yahooSym,
      isEtf,
    };
  }

  // 4. 解析显示带显式前缀的情况 (如 sh600519, sz000001, bj830001, hk00700, usAAPL, jp9984, kr005930, tw2330, etf510300)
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
      isEtf: explicitEtf || (market === 'SH' && (padSym.startsWith('51') || padSym.startsWith('56') || padSym.startsWith('58'))) || (market === 'SZ' && (padSym.startsWith('15') || padSym.startsWith('16'))) || (market === 'US' && POPULAR_ETFS.has(padSym)),
    };
  }

  // 5. 无前缀纯数字/纯英文启发式推断 (支持 4位、5位、6位数字代码)
  const upperWork = workStr.toUpperCase();
  if (/^\d{4,6}$/.test(upperWork)) {
    if (upperWork.length === 4 || upperWork.length === 5) {
      if (upperWork.startsWith('0')) {
        const padSym = upperWork.padStart(5, '0');
        return { raw: clean, market: 'HK', symbol: padSym, prefixedSymbol: `hk${padSym}`, eastmoneySecId: `116.${padSym}`, yahooSymbol: `${padSym.slice(-4)}.HK`, isEtf: explicitEtf };
      }
      if (upperWork.startsWith('9') || upperWork.startsWith('7')) {
        return { raw: clean, market: 'JP', symbol: upperWork, prefixedSymbol: `jp${upperWork}`, eastmoneySecId: `105.${upperWork}`, yahooSymbol: `${upperWork}.T`, isEtf: explicitEtf };
      }
      if (upperWork.startsWith('2')) {
        return { raw: clean, market: 'TW', symbol: upperWork, prefixedSymbol: `tw${upperWork}`, eastmoneySecId: `128.${upperWork}`, yahooSymbol: `${upperWork}.TW`, isEtf: explicitEtf };
      }
      const padSym = upperWork.padStart(5, '0');
      return { raw: clean, market: 'HK', symbol: padSym, prefixedSymbol: `hk${padSym}`, eastmoneySecId: `116.${padSym}`, yahooSymbol: `${padSym.slice(-4)}.HK`, isEtf: explicitEtf };
    }
    if (upperWork.startsWith('51') || upperWork.startsWith('56') || upperWork.startsWith('58')) {
      return { raw: clean, market: 'SH', symbol: upperWork, prefixedSymbol: `sh${upperWork}`, eastmoneySecId: `1.${upperWork}`, yahooSymbol: `${upperWork}.SS`, isEtf: true };
    }
    if (upperWork.startsWith('15') || upperWork.startsWith('16')) {
      return { raw: clean, market: 'SZ', symbol: upperWork, prefixedSymbol: `sz${upperWork}`, eastmoneySecId: `0.${upperWork}`, yahooSymbol: `${upperWork}.SZ`, isEtf: true };
    }
    if (upperWork.startsWith('6') || upperWork.startsWith('9')) {
      return { raw: clean, market: 'SH', symbol: upperWork, prefixedSymbol: `sh${upperWork}`, eastmoneySecId: `1.${upperWork}`, yahooSymbol: `${upperWork}.SS`, isEtf: explicitEtf };
    }
    if (upperWork.startsWith('0') || upperWork.startsWith('3')) {
      return { raw: clean, market: 'SZ', symbol: upperWork, prefixedSymbol: `sz${upperWork}`, eastmoneySecId: `0.${upperWork}`, yahooSymbol: `${upperWork}.SZ`, isEtf: explicitEtf };
    }
    if (upperWork.startsWith('8') || upperWork.startsWith('4') || upperWork.startsWith('92')) {
      return { raw: clean, market: 'BJ', symbol: upperWork, prefixedSymbol: `bj${upperWork}`, eastmoneySecId: `0.${upperWork}`, yahooSymbol: `${upperWork}.BJ`, isEtf: explicitEtf };
    }
  }

  // 纯英文默认判为美股 (US)
  if (/^[A-Za-z]+$/.test(upperWork)) {
    return {
      raw: clean,
      market: 'US',
      symbol: upperWork,
      prefixedSymbol: `us${upperWork}`,
      eastmoneySecId: `105.${upperWork}`,
      yahooSymbol: upperWork,
      isEtf: explicitEtf || POPULAR_ETFS.has(upperWork),
    };
  }

  // 兜底返回
  return {
    raw: clean,
    market: 'SH',
    symbol: upperWork,
    prefixedSymbol: `sh${upperWork}`,
    eastmoneySecId: `1.${upperWork}`,
    yahooSymbol: `${upperWork}.SS`,
    isEtf: explicitEtf,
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

