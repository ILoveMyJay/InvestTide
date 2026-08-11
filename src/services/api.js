// src/services/api.js
// StockScope 前端核心 API 请求服务 (带重试、多源 JSONP 兜底与 Edge API 桥接)

import { parseTicker } from '../utils/ticker.js';

// 内存缓存 Map
const dataCache = new Map();

// 原生浏览器 JSONP 请求器 (绕过 Cloudflare Egress IP 限制与 CORS)
export function fetchJsonp(url, timeoutMs = 8000) {
  return new Promise((resolve, reject) => {
    const callbackName = 'jsonp_' + Math.random().toString(36).substring(2, 10);
    const script = document.createElement('script');

    const delimiter = url.includes('?') ? '&' : '?';
    const jsonpUrl = `${url}${delimiter}cb=${callbackName}`;

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(`JSONP timeout: ${url}`));
    }, timeoutMs);

    function cleanup() {
      if (script.parentNode) script.parentNode.removeChild(script);
      delete window[callbackName];
      clearTimeout(timer);
    }

    window[callbackName] = (data) => {
      cleanup();
      resolve(data);
    };

    script.onerror = () => {
      cleanup();
      reject(new Error(`JSONP error: ${url}`));
    };

    script.src = jsonpUrl;
    document.head.appendChild(script);
  });
}

// 将 Pages Functions API 路由转换为直接的东方财富 Live API URL (JSONP 备用)
function getDirectEastmoneyUrl(apiUrl) {
  const urlObj = new URL(apiUrl, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  const pathname = urlObj.pathname;
  const searchParams = urlObj.searchParams;
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';

  if (pathname.startsWith('/api/indices')) {
    const secids = '1.000001,0.399001,0.399006,1.000688,100.N225,100.KS11,100.HSI,100.NDX';
    const fields = 'f2,f3,f4,f5,f6,f12,f14,f104,f105,f106';
    return `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;
  }

  if (pathname.startsWith('/api/kline')) {
    const rawSecid = searchParams.get('secid') || '1.000001';
    const secid = parseTicker(rawSecid).eastmoneySecId;
    const klt = searchParams.get('klt') || '101';
    const lmt = searchParams.get('lmt') || '300';
    const fields1 = 'f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13';
    const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61';
    return `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&klt=${klt}&fqt=1&beg=20200101&end=20500101&lmt=${lmt}&fields1=${fields1}&fields2=${fields2}&ut=${ut}`;
  }

  if (pathname.startsWith('/api/quote')) {
    const rawSecids = searchParams.get('secids') || searchParams.get('secid') || '1.600519,0.000001,0.300750';
    const secids = rawSecids.split(',').map(s => parseTicker(s).eastmoneySecId).join(',');
    const fields = 'f2,f3,f4,f5,f6,f9,f12,f14,f20,f21,f23,f127';
    return `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;
  }

  if (pathname.startsWith('/api/dde')) {
    const rawCode = searchParams.get('code') || searchParams.get('secid') || '600519';
    const secid = parseTicker(rawCode).eastmoneySecId;
    const lmt = searchParams.get('days') || searchParams.get('lmt') || '150';
    const fields1 = 'f1,f2,f3,f7';
    const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65';
    return `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=${lmt}&fields1=${fields1}&fields2=${fields2}`;
  }

  if (pathname.startsWith('/api/flow')) {
    const rawSecid = searchParams.get('secid') || '1.600519';
    const secid = parseTicker(rawSecid).eastmoneySecId;
    const fields1 = 'f1,f2,f3,f7';
    const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65';
    return `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=30&fields1=${fields1}&fields2=${fields2}`;
  }

  if (pathname.startsWith('/api/north')) {
    return 'https://push2his.eastmoney.com/api/qt/kamt.kline/get?fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56&klt=101&lmt=10&ut=b2884a393a59ad64002292a3e90d46a5';
  }

  if (pathname.startsWith('/api/sectors')) {
    return 'https://push2.eastmoney.com/api/qt/clist/get?fs=m:90+t:2&fid=f62&po=1&pz=20&pn=1&np=1&fltt=2&invt=2&fields=f12,f14,f2,f3,f62';
  }

  if (pathname.startsWith('/api/market')) {
    const secids = '1.000001,0.399001';
    const fields = 'f2,f3,f6,f104,f105,f106';
    return `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;
  }

  if (pathname.startsWith('/api/search')) {
    const q = searchParams.get('q') || '';
    const token = 'D43BF722C8E33BDC906FB84D85E326E8';
    return `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&token=${token}`;
  }

  return null;
}

// 双重保险 Fetch 策略 (Pages Functions 优先，若遭 502/拦截自动平滑升级为直连 JSONP)
export async function fetchWithRetry(url, options = {}, retries = 1, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);

    if (res.ok) {
      const data = await res.json();
      dataCache.set(url, data);
      return data;
    }
    throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    clearTimeout(timer);

    // 如果是前端浏览器环境且针对行情 API
    if (typeof window !== 'undefined' && url.startsWith('/api/')) {
      const directUrl = getDirectEastmoneyUrl(url);
      if (directUrl) {
        try {
          const directData = await fetchJsonp(directUrl, timeoutMs);
          dataCache.set(url, directData);
          return directData;
        } catch (jsonpErr) {
          console.warn('[JSONP Fallback Failed]', jsonpErr);
        }
      }
    }

    if (retries > 0) {
      await new Promise(r => setTimeout(r, 400));
      return fetchWithRetry(url, options, retries - 1, timeoutMs);
    }

    if (dataCache.has(url)) {
      return dataCache.get(url);
    }

    throw err;
  }
}

// 行情接口导出
export async function fetchQuote(secids) {
  if (!secids) return null;
  const normalizedSecids = secids.split(',').map(s => parseTicker(s).eastmoneySecId).join(',');
  return fetchWithRetry(`/api/quote?secids=${encodeURIComponent(normalizedSecids)}`, {}, 1, 5000);
}

// K 线数据接口导出
export async function fetchKline(secid, klt = '101', lmt = '300') {
  if (!secid) return null;
  const normalizedSecid = parseTicker(secid).eastmoneySecId;
  return fetchWithRetry(`/api/kline?secid=${encodeURIComponent(normalizedSecid)}&klt=${klt}&lmt=${lmt}`, {}, 1, 6000);
}

// DDE 大单净量接口导出
export async function fetchDde(code, days = '150') {
  if (!code) return null;
  return fetchWithRetry(`/api/dde?code=${encodeURIComponent(code)}&days=${days}`, {}, 1, 6000);
}

// AI 新闻搜索与全网新闻接口导出
export async function fetchNews(query = 'AI 科技 美股', category = 'all', limit = 30) {
  const params = new URLSearchParams({ q: query, category, limit: String(limit) });
  return fetchWithRetry(`/api/news?${params.toString()}`, {}, 1, 6000);
}

// 美股与全球社交舆情接口导出
export async function fetchSocialSentiment(symbol = 'NVDA', market = '', limit = 20) {
  const norm = parseTicker(symbol);
  const targetSymbol = norm.symbol || symbol;
  const targetMarket = market || norm.market.toLowerCase();
  const params = new URLSearchParams({ symbol: targetSymbol, market: targetMarket, limit: String(limit) });
  return fetchWithRetry(`/api/social-sentiment?${params.toString()}`, {}, 1, 6000);
}

// 获取全球宏观与科技重大事件 & CapEx 监控数据
export async function fetchMarketEvents() {
  return fetchWithRetry('/api/events', {}, 1, 5000);
}

// 事件 CRUD 操作
export async function addEvent(eventData) {
  const res = await fetch('/api/events', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(eventData),
  });
  return res.json();
}

export async function updateEvent(id, eventData) {
  const res = await fetch(`/api/events?id=${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(eventData),
  });
  return res.json();
}

export async function deleteEvent(id) {
  const res = await fetch(`/api/events?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  return res.json();
}

// 看板数据查询
export async function fetchDashboardData(type, params = {}) {
  const queryParams = new URLSearchParams({ type, ...params });
  return fetchWithRetry(`/api/dashboard?${queryParams}`, {}, 1, 5000);
}
