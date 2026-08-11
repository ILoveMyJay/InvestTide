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

  // 如果没有绑定 D1 数据库，优雅返回空数据
  if (!DB) {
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

      default: {
        return Response.json({
          success: false,
          error: 'Invalid or missing type parameter. Supported types: earnings, futures, macro, auto-news, cron-logs'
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
