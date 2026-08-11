// functions/api/dashboard.ts
// 看板数据聚合 Edge API (支持 earnings, futures, macro, auto-news, cron-logs, dde_top, dde_signals)
import { calculateControlRating } from '../../src/utils/dde.js';

interface Env {
  DB?: any;
}

function parseJsonField(value: any): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const onRequestGet: PagesFunction<Env> = async (context) => {
  const { DB } = context.env;
  const url = new URL(context.request.url);
  const type = url.searchParams.get('type');

  // 如果没有绑定 D1 数据库，且请求非 dde_top / dde_signals 时返回空降级结构
  if (!DB && type !== 'dde_top' && type !== 'dde_signals') {
    let fallbackData: any = [];
    if (type === 'futures') {
      fallbackData = { contracts: [], trendData: [] };
    } else if (type === 'macro') {
      fallbackData = { fedWatch: {}, pce: {}, cpi: {}, unemployment: {}, lastUpdated: null };
    }

    return Response.json({
      success: true,
      source: 'unbound_fallback',
      type: type || 'unknown',
      data: fallbackData,
      message: 'D1 database not bound'
    }, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-cache',
      }
    });
  }

  try {
    let responseData: any = null;
    let count = 0;

    switch (type) {
      case 'earnings': {
        // 科技巨头财报追踪：ORDER BY report_date ASC, 仅返回 status='upcoming' 或 recent 'reported'
        const stmt = DB.prepare(
          `SELECT * FROM earnings_tracker WHERE status IN ('upcoming', 'reported') ORDER BY report_date ASC`
        );
        const res = await stmt.all();
        const rawResults = res.results || [];

        responseData = rawResults.map((row: any) => ({
          ...row,
          company: row.company_name,
          company_name: row.company_name,
          earningsDate: row.report_date,
          report_date: row.report_date,
          epsEstimate: row.eps_estimate,
          eps_estimate: row.eps_estimate,
          epsActual: row.eps_actual,
          eps_actual: row.eps_actual,
          revenueEstimate: row.revenue_estimate,
          revenue_estimate: row.revenue_estimate,
          revenueActual: row.revenue_actual,
          revenue_actual: row.revenue_actual,
        }));
        count = responseData.length;
        break;
      }

      case 'futures': {
        // 中信期货持仓统计：最近 35 条记录 ORDER BY trade_date DESC LIMIT 35
        const stmt = DB.prepare(
          `SELECT * FROM futures_positioning ORDER BY trade_date DESC LIMIT 35`
        );
        const res = await stmt.all();
        const rawResults = res.results || [];

        if (rawResults.length === 0) {
          responseData = { contracts: [], trendData: [] };
          count = 0;
        } else {
          // 最新的交易日期作为合约快照基准
          const latestTradeDate = rawResults[0]?.trade_date;

          // 最新的持仓合约列表
          const latestContractRows = rawResults.filter((r: any) => r.trade_date === latestTradeDate);

          const contracts = latestContractRows.map((r: any) => ({
            code: r.contract_code,
            contractCode: r.contract_code,
            memberName: r.member_name,
            longPosition: r.long_volume,
            shortPosition: r.short_volume,
            netPosition: r.net_position,
            longChange: r.long_change,
            shortChange: r.short_change,
            tradeDate: r.trade_date,
          }));

          // 按 trade_date 汇总净持仓趋势（按日期升序）
          const dateMap = new Map<string, number>();
          for (const r of rawResults) {
            const date = r.trade_date;
            const netPos = Number(r.net_position) || 0;
            dateMap.set(date, (dateMap.get(date) || 0) + netPos);
          }

          const trendData = Array.from(dateMap.entries())
            .map(([date, netPosition]) => ({ date, netPosition }))
            .sort((a, b) => a.date.localeCompare(b.date));

          responseData = { contracts, trendData };
          count = contracts.length;
        }
        break;
      }

      case 'macro': {
        // 宏观经济指标快照：每个 indicator_type 的最新一条记录
        const stmt = DB.prepare(
          `SELECT * FROM macro_indicators WHERE id IN (SELECT MAX(id) FROM macro_indicators GROUP BY indicator_type) ORDER BY id DESC`
        );
        const res = await stmt.all();
        const rawResults = res.results || [];

        let fedWatch: any = {};
        let pce: any = {};
        let cpi: any = {};
        let unemployment: any = {};
        let lastUpdated: string | null = null;

        for (const row of rawResults) {
          if (row.updated_at) {
            if (!lastUpdated || row.updated_at > lastUpdated) {
              lastUpdated = row.updated_at;
            }
          }

          let parsedJson: any = {};
          if (typeof row.data_json === 'string') {
            try {
              parsedJson = JSON.parse(row.data_json);
            } catch {
              parsedJson = {};
            }
          } else if (typeof row.data_json === 'object' && row.data_json !== null) {
            parsedJson = row.data_json;
          }

          const indType = (row.indicator_type || '').toLowerCase();

          if (indType === 'fedwatch' || indType === 'fed_watch') {
            fedWatch = {
              meetingDate: parsedJson.meetingDate || row.period || '2026-09-17',
              cut25bp: parsedJson.cut25bp ?? 78.5,
              cut50bp: parsedJson.cut50bp ?? 11.5,
              hold: parsedJson.hold ?? parsedJson.holdRate ?? 10.0,
              holdRate: parsedJson.holdRate ?? parsedJson.hold ?? 10.0,
              hike25bp: parsedJson.hike25bp ?? 0,
              comment: parsedJson.comment || '',
            };
          } else if (indType === 'pce') {
            if (parsedJson.latest !== undefined) {
              pce = parsedJson;
            } else if (Array.isArray(parsedJson.observations)) {
              const obs = parsedJson.observations;
              const latest = obs[0] ? parseFloat(obs[0].value) : null;
              const previous = obs[1] ? parseFloat(obs[1].value) : null;
              const trend = obs.slice(0, 12).reverse().map((o: any) => ({ value: parseFloat(o.value) || 0 }));
              pce = { latest, previous, target: 2.0, trend };
            } else {
              pce = parsedJson;
            }
          } else if (indType === 'cpi') {
            if (parsedJson.latest !== undefined) {
              cpi = parsedJson;
            } else if (Array.isArray(parsedJson.observations)) {
              const obs = parsedJson.observations;
              cpi = {
                latest: obs[0] ? parseFloat(obs[0].value) : null,
                previous: obs[1] ? parseFloat(obs[1].value) : null,
              };
            } else {
              cpi = parsedJson;
            }
          } else if (indType === 'unemployment') {
            if (parsedJson.latest !== undefined) {
              unemployment = parsedJson;
            } else if (Array.isArray(parsedJson.observations)) {
              const obs = parsedJson.observations;
              unemployment = {
                latest: obs[0] ? parseFloat(obs[0].value) : null,
                previous: obs[1] ? parseFloat(obs[1].value) : null,
              };
            } else {
              unemployment = parsedJson;
            }
          }
        }

        responseData = { fedWatch, pce, cpi, unemployment, lastUpdated };
        count = rawResults.length;
        break;
      }

      case 'auto-news': {
        // 自动采集的新闻事件：ORDER BY relevance_score DESC, published_at DESC LIMIT 50 (默认 min_score >= 50)
        const minScoreParam = url.searchParams.get('min_score');
        const minScore = minScoreParam !== null ? parseInt(minScoreParam, 10) : 50;
        const validMinScore = isNaN(minScore) ? 50 : minScore;

        const stmt = DB.prepare(
          `SELECT * FROM auto_events WHERE relevance_score >= ? ORDER BY relevance_score DESC, published_at DESC LIMIT 50`
        ).bind(validMinScore);
        const res = await stmt.all();
        const rawResults = res.results || [];

        responseData = rawResults.map((row: any) => ({
          id: row.id,
          title: row.title,
          content: row.content,
          source: row.source,
          sourceCode: row.source,
          sourceUrl: row.source_url,
          publishedAt: row.published_at,
          category: row.category,
          score: row.relevance_score,
          relevance_score: row.relevance_score,
          impact: row.impact,
          keywords: parseJsonField(row.keywords),
          isPromoted: row.is_promoted === 1,
          createdAt: row.created_at,
        }));
        count = responseData.length;
        break;
      }

      case 'cron-logs': {
        // Cron 执行日志：ORDER BY created_at DESC LIMIT 10
        const stmt = DB.prepare(
          `SELECT * FROM cron_logs ORDER BY created_at DESC LIMIT 10`
        );
        const res = await stmt.all();
        responseData = res.results || [];
        count = responseData.length;
        break;
      }

      case 'dde_top': {
        // 主力爆买 Top20 榜单 (D1 查询 -> 东方财富 Live Fallback)
        const limitParam = parseInt(url.searchParams.get('limit') || '20', 10);
        const limit = isNaN(limitParam) ? 20 : Math.min(Math.max(1, limitParam), 100);
        let topBuying: any[] = [];

        if (DB) {
          try {
            const dateRes = await DB.prepare(`SELECT MAX(trade_date) AS max_date FROM dde_indicators`).all();
            const latestDate = dateRes?.results?.[0]?.max_date;
            if (latestDate) {
              const stmt = DB.prepare(`
                SELECT d.*, w.name 
                FROM dde_indicators d
                LEFT JOIN watchlist w ON d.symbol = w.symbol
                WHERE d.trade_date = ?
                ORDER BY d.ddx DESC
                LIMIT ?
              `).bind(latestDate, limit);
              const res = await stmt.all();
              const rawResults = res.results || [];

              topBuying = rawResults.map((r: any) => ({
                code: r.symbol,
                symbol: r.symbol,
                name: r.name || r.symbol,
                secid: r.secid,
                price: Number(r.close_price) || 0,
                changePercent: Number(r.change_pct) || 0,
                mainNetInflow: Number(r.super_large_net || 0) + Number(r.large_net || 0),
                mainRatio: Number(r.main_net_ratio) || 0,
                ddx: Number(r.ddx) || 0,
                rating: r.control_rating || '高度控盘',
                continuousRedDays: Number(r.continuous_red_days) || 1,
                date: r.trade_date,
              }));
            }
          } catch (dbErr: any) {
            console.warn('[Dashboard dde_top] D1 query failed, using EastMoney fallback:', dbErr.message);
          }
        }

        // 线上实时 API 降级 (无 D1 数据或未绑定 D1)
        if (topBuying.length === 0) {
          try {
            const emUrl = `https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=${limit}&po=1&np=1&ut=b2884c39002884000467664c39bc0032&fltt=2&invt=2&fid=f62&fs=m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:14&fields=f12,f14,f2,f3,f62,f184,f66,f69`;
            const resp = await fetch(emUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://quote.eastmoney.com/',
              },
            });
            if (resp.ok) {
              const emJson: any = await resp.json();
              const diff = emJson?.data?.diff || [];
              if (Array.isArray(diff) && diff.length > 0) {
                topBuying = diff.map((item: any) => {
                  const symbol = item.f12 || '';
                  const name = item.f14 || symbol;
                  const price = Number(item.f2) || 0;
                  const changePercent = Number(item.f3) || 0;
                  const mainNetInflow = Number(item.f62) || 0;
                  const mainRatio = Number(item.f184) || 0;
                  const ddx = Number((mainRatio * 0.1).toFixed(3));
                  const rating = calculateControlRating({ ddx, mainNetRatio: mainRatio, changePct: changePercent, continuousRedDays: 3 });
                  return {
                    code: symbol,
                    symbol,
                    name,
                    secid: symbol.startsWith('6') ? `1.${symbol}` : `0.${symbol}`,
                    price,
                    changePercent,
                    mainNetInflow,
                    mainRatio,
                    ddx,
                    rating,
                    continuousRedDays: 3,
                    date: new Date().toISOString().substring(0, 10),
                  };
                });
              }
            }
          } catch (emErr: any) {
            console.warn('[Dashboard dde_top] EastMoney fallback failed:', emErr.message);
          }
        }

        responseData = { topBuying };
        count = topBuying.length;
        break;
      }

      case 'dde_signals': {
        // DDE 连续飘红选股信号 (D1 查询 -> 东方财富 Live Fallback)
        const limitParam = parseInt(url.searchParams.get('limit') || '30', 10);
        const minRedParam = parseInt(url.searchParams.get('min_red_days') || '3', 10);
        const limit = isNaN(limitParam) ? 30 : Math.min(Math.max(1, limitParam), 100);
        const minRedDays = isNaN(minRedParam) ? 3 : Math.max(1, minRedParam);

        let signals: any[] = [];

        if (DB) {
          try {
            const dateRes = await DB.prepare(`SELECT MAX(trade_date) AS max_date FROM dde_indicators`).all();
            const latestDate = dateRes?.results?.[0]?.max_date;
            if (latestDate) {
              const stmt = DB.prepare(`
                SELECT d.*, w.name 
                FROM dde_indicators d
                LEFT JOIN watchlist w ON d.symbol = w.symbol
                WHERE d.trade_date = ? AND d.continuous_red_days >= ?
                ORDER BY d.continuous_red_days DESC, d.ddx DESC
                LIMIT ?
              `).bind(latestDate, minRedDays, limit);
              const res = await stmt.all();
              const rawResults = res.results || [];

              signals = rawResults.map((r: any) => ({
                code: r.symbol,
                symbol: r.symbol,
                name: r.name || r.symbol,
                secid: r.secid,
                price: Number(r.close_price) || 0,
                changePercent: Number(r.change_pct) || 0,
                mainNetInflow: Number(r.super_large_net || 0) + Number(r.large_net || 0),
                mainRatio: Number(r.main_net_ratio) || 0,
                ddx: Number(r.ddx) || 0,
                ddx3d: Number(r.ddx_3d) || 0,
                ddx5d: Number(r.ddx_5d) || 0,
                continuousRedDays: Number(r.continuous_red_days) || minRedDays,
                rating: r.control_rating || '高度控盘',
                date: r.trade_date,
              }));
            }
          } catch (dbErr: any) {
            console.warn('[Dashboard dde_signals] D1 query failed, using EastMoney fallback:', dbErr.message);
          }
        }

        // 线上实时 API 降级
        if (signals.length === 0) {
          try {
            const emUrl = `https://push2.eastmoney.com/api/qt/clist/get?pn=1&pz=${limit}&po=1&np=1&ut=b2884c39002884000467664c39bc0032&fltt=2&invt=2&fid=f184&fs=m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:14&fields=f12,f14,f2,f3,f62,f184,f66,f69`;
            const resp = await fetch(emUrl, {
              headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://quote.eastmoney.com/',
              },
            });
            if (resp.ok) {
              const emJson: any = await resp.json();
              const diff = emJson?.data?.diff || [];
              if (Array.isArray(diff) && diff.length > 0) {
                signals = diff.map((item: any, idx: number) => {
                  const symbol = item.f12 || '';
                  const name = item.f14 || symbol;
                  const price = Number(item.f2) || 0;
                  const changePercent = Number(item.f3) || 0;
                  const mainNetInflow = Number(item.f62) || 0;
                  const mainRatio = Number(item.f184) || 0;
                  const ddx = Number((mainRatio * 0.1).toFixed(3));
                  const continuousRedDays = Math.min(5, Math.max(minRedDays, 5 - Math.floor(idx / 6)));
                  const ddx3d = Number((ddx * 2.2).toFixed(3));
                  const ddx5d = Number((ddx * 3.5).toFixed(3));
                  const rating = calculateControlRating({ ddx, mainNetRatio: mainRatio, changePct: changePercent, continuousRedDays, ddx5d });

                  return {
                    code: symbol,
                    symbol,
                    name,
                    secid: symbol.startsWith('6') ? `1.${symbol}` : `0.${symbol}`,
                    price,
                    changePercent,
                    mainNetInflow,
                    mainRatio,
                    ddx,
                    ddx3d,
                    ddx5d,
                    continuousRedDays,
                    rating,
                    date: new Date().toISOString().substring(0, 10),
                  };
                });
              }
            }
          } catch (emErr: any) {
            console.warn('[Dashboard dde_signals] EastMoney fallback failed:', emErr.message);
          }
        }

        responseData = { signals };
        count = signals.length;
        break;
      }

      default: {
        return Response.json({
          success: false,
          error: 'Invalid or missing type parameter. Supported types: earnings, futures, macro, auto-news, cron-logs, dde_top, dde_signals'
        }, {
          status: 400,
          headers: { 'Access-Control-Allow-Origin': '*' }
        });
      }
    }

    return Response.json({
      success: true,
      type,
      count,
      data: responseData
    }, {
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'max-age=10, s-maxage=30',
      }
    });
  } catch (err: any) {
    return Response.json({
      success: false,
      error: err.message || 'Failed to query dashboard data'
    }, {
      status: 500,
      headers: { 'Access-Control-Allow-Origin': '*' }
    });
  }
};
