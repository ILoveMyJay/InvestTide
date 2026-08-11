// functions/api/dde.ts
// DDE 大单净量与主力资金 Edge API (D1 查询与 东方财富 Live Fallback)
import { parseTicker } from '../../src/utils/ticker.js';
import { calculateDdeSeries } from '../../src/utils/dde.js';

interface Env {
  DB?: D1Database;
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { DB } = context.env;
  const url = new URL(context.request.url);

  const rawCode = url.searchParams.get('code') || url.searchParams.get('secid') || url.searchParams.get('symbol') || '600519';
  const daysParam = parseInt(url.searchParams.get('days') || '60', 10);
  const days = isNaN(daysParam) ? 60 : Math.min(Math.max(1, daysParam), 150);

  const norm = parseTicker(rawCode);
  const symbol = norm.symbol || '600519';
  const secid = norm.eastmoneySecId || '1.600519';

  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'max-age=10, s-maxage=30',
  };

  // 1. 优先尝试从 Cloudflare D1 数据库查询历史数据
  if (DB) {
    try {
      const stmt = DB.prepare(`
        SELECT 
          d.symbol, d.secid, d.trade_date, d.ddx, d.ddy, d.ddz, d.main_net_ratio,
          d.super_large_net, d.large_net, d.medium_net, d.small_net,
          d.ddx_3d, d.ddx_5d, d.ddx_10d, d.red_days_10d, d.continuous_red_days,
          d.control_rating, d.close_price, d.change_pct,
          f.super_large_inflow, f.super_large_outflow,
          f.large_inflow, f.large_outflow, f.medium_inflow, f.medium_outflow,
          f.small_inflow, f.small_outflow, f.main_inflow, f.retail_inflow, f.total_turnover
        FROM dde_indicators d
        LEFT JOIN fund_flow_daily f ON d.symbol = f.symbol AND d.trade_date = f.trade_date
        WHERE d.symbol = ? OR d.secid = ?
        ORDER BY d.trade_date DESC
        LIMIT ?
      `).bind(symbol, secid, days);

      const res = await stmt.all();
      const rows = res.results || [];

      if (rows.length > 0) {
        // 将按 trade_date DESC 查出的最新 N 条记录翻转/按升序排列，以便前端展现时间轴从旧到新
        const sortedRows = [...rows].reverse();
        const history = sortedRows.map((row: any) => ({
          date: row.trade_date,
          tradeDate: row.trade_date,
          symbol: row.symbol,
          secid: row.secid,
          close: Number(row.close_price) || 0,
          changePct: Number(row.change_pct) || 0,
          ddx: Number(row.ddx) || 0,
          ddy: Number(row.ddy) || 0,
          ddz: Number(row.ddz) || 0,
          superLargeNet: Number(row.super_large_net) || 0,
          largeNet: Number(row.large_net) || 0,
          mediumNet: Number(row.medium_net) || 0,
          smallNet: Number(row.small_net) || 0,
          mainInflow: Number(row.main_inflow) || (Number(row.super_large_net || 0) + Number(row.large_net || 0)),
          retailInflow: Number(row.retail_inflow) || (Number(row.medium_net || 0) + Number(row.small_net || 0)),
          mainRatio: Number(row.main_net_ratio) || 0,
          ddx3d: Number(row.ddx_3d) || 0,
          ddx5d: Number(row.ddx_5d) || 0,
          ddx10d: Number(row.ddx_10d) || 0,
          redDays10d: Number(row.red_days_10d) || 0,
          continuousRedDays: Number(row.continuous_red_days) || 0,
          rating: row.control_rating || '中性',
          controlRating: row.control_rating || '中性',
        }));

        const latest = history[history.length - 1];
        const summary = {
          latestDate: latest.date,
          ddx: latest.ddx,
          ddy: latest.ddy,
          mainNetRatio: latest.mainRatio,
          superLargeNet: latest.superLargeNet,
          largeNet: latest.largeNet,
          mediumNet: latest.mediumNet,
          smallNet: latest.smallNet,
          continuousRedDays: latest.continuousRedDays,
          controlRating: latest.rating,
        };

        return new Response(JSON.stringify({
          success: true,
          source: 'd1',
          code: symbol,
          secid,
          summary,
          history,
        }), { headers });
      }
    } catch (dbErr: any) {
      console.warn('[DDE Edge API] D1 query failed, executing fallback:', dbErr.message);
    }
  }

  // 2. 次级/兜底：调用东方财富 Live API 动态解析并计算 DDE
  try {
    const fields1 = 'f1,f2,f3,f7';
    const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65';
    const targetUrl = `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=${days}&fields1=${fields1}&fields2=${fields2}`;

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (resp.ok) {
      const data: any = await resp.json();
      const klines: string[] = data?.data?.klines || [];

      if (Array.isArray(klines) && klines.length > 0) {
        // 解析 EastMoney 日线资金流 CSV 格式
        const rawItems = klines.map((line) => {
          const parts = line.split(',');
          // f51: 日期, f52: 主力净额, f53: 小单净额, f54: 中单净额, f55: 大单净额, f56: 超大单净额
          // f57: 主力占比, f58: 小单占比, f59: 中单占比, f60: 大单占比, f61: 超大单占比
          // f62: 收盘价, f63: 涨跌幅
          return {
            trade_date: parts[0] || '',
            mainNet: parseFloat(parts[1]) || 0,
            smallNet: parseFloat(parts[2]) || 0,
            mediumNet: parseFloat(parts[3]) || 0,
            largeNet: parseFloat(parts[4]) || 0,
            superLargeNet: parseFloat(parts[5]) || 0,
            mainRatio: parseFloat(parts[6]) || 0,
            close: parseFloat(parts[11]) || 0,
            changePct: parseFloat(parts[12]) || 0,
            symbol,
            secid,
          };
        });

        // 统一套用 DDE 量化引擎算术逻辑进行计算
        const history = calculateDdeSeries(rawItems);
        const latest = history[history.length - 1];

        const summary = latest ? {
          latestDate: latest.date,
          ddx: latest.ddx,
          ddy: latest.ddy,
          mainNetRatio: latest.mainRatio,
          superLargeNet: latest.superLargeNet,
          largeNet: latest.largeNet,
          mediumNet: latest.mediumNet,
          smallNet: latest.smallNet,
          continuousRedDays: latest.continuousRedDays,
          controlRating: latest.rating,
        } : null;

        return new Response(JSON.stringify({
          success: true,
          source: 'eastmoney_fallback',
          code: symbol,
          secid,
          summary,
          history,
        }), { headers });
      }
    }
  } catch (err: any) {
    console.warn('[DDE Edge API] EastMoney Live Fallback failed:', err.message);
  }

  // 3. 终极兜底 (零崩溃空结构)
  return new Response(JSON.stringify({
    success: true,
    source: 'empty_fallback',
    code: symbol,
    secid,
    summary: {
      latestDate: new Date().toISOString().substring(0, 10),
      ddx: 0,
      ddy: 0,
      mainNetRatio: 0,
      superLargeNet: 0,
      largeNet: 0,
      mediumNet: 0,
      smallNet: 0,
      continuousRedDays: 0,
      controlRating: '中性',
    },
    history: [],
  }), { headers });
};
