import type { Env, ScoredNewsItem, FuturesPosition, EarningsData, MacroIndicator, FundFlowRecord, DdeRecord } from './types';
import { scoreAndFilter } from './filter';
import { deduplicateAgainstDb } from './dedup';
import { isPromotedEvent, writePromotedEvents } from './promoter';

// ── 中文数据源 ──
import { fetchEastmoneyNews } from './sources/eastmoney-news';
import { fetchEastmoneyFutures } from './sources/eastmoney-futures';
import { fetchEastmoneyEarnings } from './sources/eastmoney-earnings';
import { fetchEastmoneyDde } from './sources/eastmoney-dde';
import { fetchWallstreetcnNews } from './sources/wallstreetcn';

// ── 国际数据源（由另一个 subagent 创建，编译前会就绪） ──
import { fetchCNBCNews } from './sources/cnbc';
import { fetchMarketWatchNews } from './sources/marketwatch';
import { fetchFedWatchData } from './sources/fedwatch';
import { fetchFredData, fetchAllFredData } from './sources/fred';

// ============================================================
// 工具函数
// ============================================================

/** 判断当前是否为中国交易日（周一～周五）且已过 15:30 CST */
function isTradingDayAfterClose(): boolean {
  const now = new Date();
  // 转为 UTC+8
  const cstOffset = 8 * 60;
  const cstTime = new Date(now.getTime() + (cstOffset + now.getTimezoneOffset()) * 60000);

  const dayOfWeek = cstTime.getDay();
  // 0 = 周日, 6 = 周六
  if (dayOfWeek === 0 || dayOfWeek === 6) return false;

  const hour = cstTime.getHours();
  const minute = cstTime.getMinutes();
  // 15:30 CST = 15*60 + 30 = 930 分钟
  return hour * 60 + minute >= 930;
}

/** 检查某张表最后更新是否超过指定小时数 */
async function isStale(
  db: D1Database,
  table: string,
  hours: number,
  timeColumn: string = 'updated_at',
): Promise<boolean> {
  try {
    const { results } = await db
      .prepare(
        `SELECT MAX(${timeColumn}) as last_update FROM ${table}`,
      )
      .all<{ last_update: string | null }>();

    if (!results || results.length === 0 || !results[0].last_update) {
      return true;
    }

    const lastUpdate = new Date(results[0].last_update).getTime();
    const threshold = Date.now() - hours * 3600 * 1000;
    return lastUpdate < threshold;
  } catch {
    return true; // 表不存在或查询失败时也视为过期
  }
}

/** 安全执行异步任务，返回结果或 null */
async function safeFetch<T>(
  name: string,
  fn: () => Promise<T>,
  stats: Map<string, { ok: boolean; count: number; ms: number }>,
): Promise<T | null> {
  const start = Date.now();
  try {
    const result = await fn();
    const count = Array.isArray(result) ? result.length : 1;
    stats.set(name, { ok: true, count, ms: Date.now() - start });
    return result;
  } catch (err) {
    console.error(`[${name}] 执行失败:`, err);
    stats.set(name, { ok: false, count: 0, ms: Date.now() - start });
    return null;
  }
}

// ============================================================
// D1 写入操作
// ============================================================

/** 批量写入评分后的新闻事件到 auto_events */
async function writeAutoEvents(
  db: D1Database,
  items: ScoredNewsItem[],
): Promise<void> {
  if (!db || items.length === 0) return;

  try {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO auto_events
       (id, title, content, source, source_url, published_at, category, relevance_score, impact, keywords, is_promoted, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    );

    const batch = items.map((item) =>
      stmt.bind(
        item.id,
        item.title,
        item.content ?? null,
        item.source,
        item.sourceUrl ?? null,
        item.publishedAt,
        item.category,
        item.relevanceScore,
        item.impact,
        JSON.stringify(item.keywords),
        isPromotedEvent(item) ? 1 : 0,
      ),
    );

    await db.batch(batch);
    console.log(`[db] 写入 ${items.length} 条事件到 auto_events`);
  } catch (err) {
    console.error('[db] writeAutoEvents 异常:', err);
  }
}

/** 将符合条件的重磅新闻自动升级入库到重大事件表 `events` */
async function promoteToMajorEvents(
  db: D1Database,
  items: ScoredNewsItem[],
): Promise<void> {
  if (!db || items.length === 0) return;

  const promoted = items.filter(
    (item) => isPromotedEvent(item) || item.relevanceScore >= 50
  );
  if (promoted.length === 0) return;

  try {
    const stmt = db.prepare(
      `INSERT OR IGNORE INTO events
       (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`
    );

    const batch = promoted.map((item) => {
      const pubDate = new Date(item.publishedAt);
      const dateStr = !isNaN(pubDate.getTime())
        ? pubDate.toISOString().substring(0, 10)
        : new Date().toISOString().substring(0, 10);
      const timeStr = !isNaN(pubDate.getTime())
        ? pubDate.toISOString().replace('T', ' ').substring(0, 16)
        : new Date().toISOString().replace('T', ' ').substring(0, 16);

      // 计算 1-5 影响分
      const score = Math.min(5, Math.max(3, Math.floor(item.relevanceScore / 20)));

      // 映射分类
      const category = item.category === 'ma' ? 'ma' :
                       item.category === 'macro' ? 'fomc' :
                       item.category === 'policy' ? 'policy' : 'capex';

      const keywords = item.keywords || [];

      return stmt.bind(
        `evt-auto-${item.id}`,
        item.title,
        timeStr,
        dateStr,
        category,
        item.impact || 'neutral',
        score,
        item.content || item.title,
        `基于全网7x24快讯核心抓取(${item.source})，关联关键字：${keywords.join(', ')}。`,
        JSON.stringify(keywords),
        item.source || '快讯源',
        'L2',
        item.sourceUrl || '',
        item.sourceUrl ? 1 : 0,
        JSON.stringify(keywords.slice(0, 3)),
      );
    });

    await db.batch(batch);
    console.log(`[db] 自动升级提升 ${promoted.length} 条重磅新闻到 events 表`);
  } catch (err) {
    console.error('[db] promoteToMajorEvents 异常:', err);
  }
}

/** 写入期货持仓数据 */
async function writeFuturesPositions(
  db: D1Database,
  positions: FuturesPosition[],
): Promise<void> {
  if (!db || positions.length === 0) return;

  try {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO futures_positioning
       (trade_date, contract_code, member_name, long_volume, short_volume, net_position, long_change, short_change, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    );

    const batch = positions.map((p) =>
      stmt.bind(
        p.tradeDate,
        p.contractCode,
        p.memberName,
        p.longVolume,
        p.shortVolume,
        p.netPosition,
        p.longChange,
        p.shortChange,
      ),
    );

    await db.batch(batch);
    console.log(`[db] 写入 ${positions.length} 条期货持仓`);
  } catch (err) {
    console.error('[db] writeFuturesPositions 异常:', err);
  }
}

/** 写入财报数据 */
async function writeEarningsData(
  db: D1Database,
  earnings: EarningsData[],
): Promise<void> {
  if (!db || earnings.length === 0) return;

  try {
    const stmt = db.prepare(
      `INSERT OR REPLACE INTO earnings_tracker
       (symbol, company_name, report_date, fiscal_quarter, eps_estimate, eps_actual, revenue_estimate, revenue_actual, guidance, status, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    );

    const batch = earnings.map((e) =>
      stmt.bind(
        e.symbol,
        e.companyName,
        e.reportDate ?? null,
        e.fiscalQuarter ?? null,
        e.epsEstimate ?? null,
        e.epsActual ?? null,
        e.revenueEstimate ?? null,
        e.revenueActual ?? null,
        e.guidance ?? null,
        e.status,
      ),
    );

    await db.batch(batch);
    console.log(`[db] 写入 ${earnings.length} 条财报数据`);
  } catch (err) {
    console.error('[db] writeEarningsData 异常:', err);
  }
}

/** 写入宏观指标数据 */
async function writeMacroIndicator(
  db: D1Database,
  indicator: MacroIndicator,
): Promise<void> {
  if (!db) return;

  try {
    // 先清理同类型的指标快照，确保插入最新的指标数据
    await db
      .prepare(`DELETE FROM macro_indicators WHERE indicator_type = ?`)
      .bind(indicator.indicatorType)
      .run();

    await db
      .prepare(
        `INSERT INTO macro_indicators
         (indicator_type, data_json, period, updated_at)
         VALUES (?, ?, ?, datetime('now'))`,
      )
      .bind(
        indicator.indicatorType,
        JSON.stringify(indicator.dataJson),
        indicator.period,
      )
      .run();

    console.log(`[db] 写入宏观指标: ${indicator.indicatorType}`);
  } catch (err) {
    console.error('[db] writeMacroIndicator 异常:', err);
  }
}

/** 批量写入 DDE 大单净量与资金流向数据 */
async function writeDdeAndFundFlow(
  db: D1Database,
  ddeRecords: DdeRecord[],
  flowRecords: FundFlowRecord[],
): Promise<void> {
  if (!db || (ddeRecords.length === 0 && flowRecords.length === 0)) return;

  try {
    const stmtFlow = db.prepare(`
      INSERT OR REPLACE INTO fund_flow_daily
      (symbol, secid, trade_date, super_large_inflow, super_large_outflow, super_large_amount,
       large_inflow, large_outflow, large_amount, medium_inflow, medium_outflow, medium_amount,
       small_inflow, small_outflow, small_amount, main_inflow, retail_inflow, total_turnover,
       main_net_ratio, close_price, change_pct, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    const stmtDde = db.prepare(`
      INSERT OR REPLACE INTO dde_indicators
      (symbol, secid, trade_date, ddx, ddy, ddz, main_net_ratio, super_large_net, large_net,
       medium_net, small_net, ddx_3d, ddx_5d, ddx_10d, red_days_10d, continuous_red_days,
       control_rating, close_price, change_pct, float_shares, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    const batch: D1PreparedStatement[] = [];

    for (const f of flowRecords) {
      batch.push(
        stmtFlow.bind(
          f.symbol, f.secid, f.trade_date, f.super_large_inflow, f.super_large_outflow, f.super_large_amount,
          f.large_inflow, f.large_outflow, f.large_amount, f.medium_inflow, f.medium_outflow, f.medium_amount,
          f.small_inflow, f.small_outflow, f.small_amount, f.main_inflow, f.retail_inflow, f.total_turnover,
          f.main_net_ratio, f.close_price, f.change_pct
        )
      );
    }

    for (const d of ddeRecords) {
      batch.push(
        stmtDde.bind(
          d.symbol, d.secid, d.trade_date, d.ddx, d.ddy, d.ddz, d.main_net_ratio, d.super_large_net, d.large_net,
          d.medium_net, d.small_net, d.ddx_3d, d.ddx_5d, d.ddx_10d, d.red_days_10d, d.continuous_red_days,
          d.control_rating, d.close_price, d.change_pct, d.float_shares
        )
      );
    }

    const chunkSize = 400;
    for (let i = 0; i < batch.length; i += chunkSize) {
      await db.batch(batch.slice(i, i + chunkSize));
    }
    console.log(`[db] 写入 ${flowRecords.length} 条资金流与 ${ddeRecords.length} 条 DDE 指标数据`);
  } catch (err) {
    console.error('[db] writeDdeAndFundFlow 异常:', err);
  }
}

/** 记录 cron 执行日志 */
async function writeCronLog(
  db: D1Database,
  durationMs: number,
  statsJson: string,
  eventCount: number,
): Promise<void> {
  if (!db) return;

  try {
    await db
      .prepare(
        `INSERT INTO cron_logs
         (run_at, sources_fetched, events_added, duration_ms, created_at)
         VALUES (datetime('now'), ?, ?, ?, datetime('now'))`,
      )
      .bind(statsJson, eventCount, durationMs)
      .run();
  } catch (err) {
    console.error('[db] writeCronLog 异常:', err);
  }
}

// ============================================================
// 主入口
// ============================================================

async function runCron(
  _event: ScheduledEvent,
  env: Env,
  ctx: ExecutionContext,
): Promise<{ durationMs: number; eventsWritten: number }> {
  const runStart = Date.now();
  const stats = new Map<string, { ok: boolean; count: number; ms: number }>();
  let totalEventsWritten = 0;

  console.log('=== stockscope-cron 开始执行 ===');

    // ────────────────────────────────────────────
    // 1. 并行获取所有新闻源
    // ────────────────────────────────────────────
    const [
      eastmoneyNews,
      wallstreetcnNews,
      cnbcNews,
      marketwatchNews,
    ] = await Promise.all([
      safeFetch('eastmoney-news', fetchEastmoneyNews, stats),
      safeFetch('wallstreetcn', fetchWallstreetcnNews, stats),
      safeFetch('cnbc', fetchCNBCNews, stats),
      safeFetch('marketwatch', fetchMarketWatchNews, stats),
    ]);

    // 合并所有新闻
    const allRawNews = [
      ...(eastmoneyNews ?? []),
      ...(wallstreetcnNews ?? []),
      ...(cnbcNews ?? []),
      ...(marketwatchNews ?? []),
    ];

    console.log(`[pipeline] 原始新闻总数: ${allRawNews.length}`);

    // ────────────────────────────────────────────
    // 2. 关键词评分与过滤
    // ────────────────────────────────────────────
    const scoredNews = scoreAndFilter(allRawNews);
    console.log(`[pipeline] 评分通过: ${scoredNews.length}/${allRawNews.length}`);

    // ────────────────────────────────────────────
    // 3. 标题去重（对比 D1 已有数据）
    // ────────────────────────────────────────────
    const uniqueNews = await deduplicateAgainstDb(env.DB, scoredNews);
    console.log(`[pipeline] 去重后: ${uniqueNews.length}/${scoredNews.length}`);

    // ────────────────────────────────────────────
    // 4. 写入新事件与重大事件提升
    // ────────────────────────────────────────────
    if (uniqueNews.length > 0) {
      await writeAutoEvents(env.DB, uniqueNews);
      await promoteToMajorEvents(env.DB, uniqueNews);
      totalEventsWritten = uniqueNews.length;
    }

    // ────────────────────────────────────────────
    // 5. 结构化数据获取（带缓存策略）
    // ────────────────────────────────────────────

    // 5a. 期货持仓 — 仅交易日 15:30 CST 后
    if (isTradingDayAfterClose()) {
      const futures = await safeFetch('eastmoney-futures', fetchEastmoneyFutures, stats);
      if (futures && futures.length > 0) {
        await writeFuturesPositions(env.DB, futures);
      }
    } else {
      console.log('[skip] 期货持仓: 非交易日或未到 15:30 CST');
    }

    // 5b. 财报数据 — 距上次更新 > 24h
    if (await isStale(env.DB, 'earnings_tracker', 24)) {
      const earnings = await safeFetch('eastmoney-earnings', fetchEastmoneyEarnings, stats);
      if (earnings && earnings.length > 0) {
        await writeEarningsData(env.DB, earnings);
      }
    } else {
      console.log('[skip] 财报数据: 上次更新 < 24h');
    }

    // 5c. FedWatch — 每次运行都获取
    const fedwatch = await safeFetch('fedwatch', fetchFedWatchData, stats);
    if (fedwatch) {
      await writeMacroIndicator(env.DB, fedwatch);
    }

    // 5d. FRED 数据 — 距上次更新 > 6h
    if (await isStale(env.DB, 'macro_indicators', 6, 'updated_at')) {
      const fredIndicators = await safeFetch(
        'fred',
        () => fetchAllFredData(env.FRED_API_KEY),
        stats,
      );
      if (fredIndicators && fredIndicators.length > 0) {
        for (const ind of fredIndicators) {
          await writeMacroIndicator(env.DB, ind);
        }
      }
    } else {
      console.log('[skip] FRED 数据: 上次更新 < 6h');
    }

    // 5e. DDE 大单净量与资金流向 — 距上次更新 > 12h
    if (await isStale(env.DB, 'dde_indicators', 12, 'updated_at')) {
      const ddeData = await safeFetch(
        'eastmoney-dde',
        () => fetchEastmoneyDde(30),
        stats,
      );
      if (ddeData && (ddeData.flowRecords.length > 0 || ddeData.ddeRecords.length > 0)) {
        await writeDdeAndFundFlow(env.DB, ddeData.ddeRecords, ddeData.flowRecords);
      }
    } else {
      console.log('[skip] DDE 数据: 上次更新 < 12h');
    }

    // ────────────────────────────────────────────
    // 6. 清理 30 天前的旧事件（不阻塞主流程）
    // ────────────────────────────────────────────
    if (env.DB) {
      ctx.waitUntil(
        env.DB
          .prepare(`DELETE FROM auto_events WHERE created_at < datetime('now', '-30 days')`)
          .run()
          .then((result) => {
            console.log(`[cleanup] 清理旧事件完成, affected: ${result.meta?.changes ?? 0}`);
          })
          .catch((err) => {
            console.error('[cleanup] 清理失败:', err);
          }),
      );
    }

    // ────────────────────────────────────────────
    // 7. 记录执行日志
    // ────────────────────────────────────────────
    const totalDuration = Date.now() - runStart;
    const statsObj = Object.fromEntries(stats);

    await writeCronLog(
      env.DB,
      totalDuration,
      JSON.stringify(statsObj),
      totalEventsWritten,
    );

    console.log(`=== stockscope-cron 完成 [${totalDuration}ms, ${totalEventsWritten} 条新事件] ===`);
    return { durationMs: totalDuration, eventsWritten: totalEventsWritten };
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    try {
      const fakeEvent = { cron: '*/30 * * * *', scheduledTime: Date.now() } as ScheduledEvent;
      const res = await runCron(fakeEvent, env, ctx);
      return new Response(JSON.stringify({ success: true, message: 'Cron execution completed on-demand', ...res }), {
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    } catch (err: any) {
      console.error('[fetch] Manual cron execution failed:', err);
      return new Response(JSON.stringify({ success: false, error: err.message || String(err) }), {
        status: 500,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
  },

  async scheduled(event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
    await runCron(event, env, ctx);
  },
};
