import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet as ddeOnRequestGet } from '../../functions/api/dde.ts';
import { onRequestGet as dashboardOnRequestGet } from '../../functions/api/dashboard.ts';
import {
  classifyOrder,
  calculateMainFundInflow,
  calculateRetailFundInflow,
  calculateMainNetRatio,
  calculateDDX,
  calculateDDY,
  calculateDDZ,
  calculateControlRating,
  calculateDdeSeries,
} from '../../src/utils/dde.js';

// ─── Helper: Immutable D1 Database Mock ────────────────────────

function createD1Mock(db: DatabaseSync) {
  return {
    prepare(sql: string) {
      return {
        sql,
        bind(...args: any[]) {
          return {
            sql,
            boundArgs: args,
            async all() {
              const results = db.prepare(sql).all(...args);
              return { results, success: true };
            },
            async run() {
              const info = db.prepare(sql).run(...args);
              return { success: true, meta: info };
            }
          };
        },
        async all() {
          const results = db.prepare(sql).all();
          return { results, success: true };
        },
        async run() {
          const info = db.prepare(sql).run();
          return { success: true, meta: info };
        }
      };
    },
    async batch(stmts: any[]) {
      db.exec('BEGIN TRANSACTION');
      try {
        for (const s of stmts) {
          const bound = s.boundArgs || [];
          db.prepare(s.sql).run(...bound);
        }
        db.exec('COMMIT');
      } catch (err) {
        db.exec('ROLLBACK');
        throw err;
      }
    }
  };
}

function initDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  const schemaSql = fs.readFileSync(path.resolve('schema.sql'), 'utf-8');
  db.exec(schemaSql);
  return db;
}

let passedCount = 0;
let failedCount = 0;
const failures: string[] = [];

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passedCount++;
  } else {
    const msg = `[FAIL] ${testName}${detail ? `: ${detail}` : ''}`;
    console.error(msg);
    failedCount++;
    failures.push(msg);
  }
}

async function runEmpiricalSuite() {
  console.log('====================================================');
  console.log(' Milestone 2 Challenger Empirical Verification Suite');
  console.log('====================================================\n');

  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 1: DDE Math & Quant Utility Functions (src/utils/dde.js)
  // ─────────────────────────────────────────────────────────────
  console.log('--- Test Group 1: Quant Math & Rating Functions ---');

  // 1.1 Order Classification
  assert(classifyOrder(1500000) === 'super_large', 'classifyOrder: >=1M is super_large');
  assert(classifyOrder(1000000) === 'super_large', 'classifyOrder: exactly 1M is super_large');
  assert(classifyOrder(500000) === 'large', 'classifyOrder: 200k-1M is large');
  assert(classifyOrder(200000) === 'large', 'classifyOrder: exactly 200k is large');
  assert(classifyOrder(100000) === 'medium', 'classifyOrder: 40k-200k is medium');
  assert(classifyOrder(40000) === 'medium', 'classifyOrder: exactly 40k is medium');
  assert(classifyOrder(39999) === 'small', 'classifyOrder: <40k is small');

  // 1.2 Inflow & Net Ratio Math
  assert(calculateMainFundInflow(500000, 300000) === 800000, 'calculateMainFundInflow sum');
  assert(calculateRetailFundInflow(100000, 50000) === 150000, 'calculateRetailFundInflow sum');
  assert(calculateMainNetRatio(800000, 10000000) === 8.0, 'calculateMainNetRatio %');
  assert(calculateMainNetRatio(800000, 0) === 0, 'calculateMainNetRatio 0 turnover edge case');

  // 1.3 DDX, DDY, DDZ Math
  assert(calculateDDX(500000, 500000, 100000000) === 1.0, 'calculateDDX math');
  assert(calculateDDZ(500000, 400000, 10000000) === 7.0, 'calculateDDZ math (super + 0.5*large)/turnover');

  // 1.4 Control Rating Logic 5 Tiers
  // Tier 1: 震荡洗盘 (ddx > 0 && changePct < -0.5)
  assert(calculateControlRating({ ddx: 0.8, mainNetRatio: 6.0, changePct: -1.2, continuousRedDays: 2, ddx5d: 1.5 }) === '震荡洗盘', 'Rating: 震荡洗盘 when ddx>0 & chg<-0.5');

  // Tier 2: 高度控盘 (continuousRedDays >= 3 && mainNetRatio > 10.0 OR ddx5d > 3.0)
  assert(calculateControlRating({ ddx: 0.5, mainNetRatio: 12.0, changePct: 1.0, continuousRedDays: 3, ddx5d: 2.0 }) === '高度控盘', 'Rating: 高度控盘 when continuousRedDays>=3 & ratio>10');
  assert(calculateControlRating({ ddx: 0.5, mainNetRatio: 4.0, changePct: 1.0, continuousRedDays: 1, ddx5d: 3.5 }) === '高度控盘', 'Rating: 高度控盘 when ddx5d > 3.0');

  // Tier 3: 主力建仓 (ddx > 0.5 && mainNetRatio > 5.0 && changePct >= -0.5)
  assert(calculateControlRating({ ddx: 0.8, mainNetRatio: 6.0, changePct: 0.5, continuousRedDays: 1, ddx5d: 1.0 }) === '主力建仓', 'Rating: 主力建仓');

  // Tier 4: 主力出货 (ddx < -0.5 && mainNetRatio < -5.0)
  assert(calculateControlRating({ ddx: -0.8, mainNetRatio: -6.0, changePct: -2.0, continuousRedDays: 0, ddx5d: -2.0 }) === '主力出货', 'Rating: 主力出货');

  // Tier 5: 中性
  assert(calculateControlRating({ ddx: 0.1, mainNetRatio: 1.0, changePct: 0.2, continuousRedDays: 1, ddx5d: 0.3 }) === '中性', 'Rating: 中性 default');

  // 1.5 calculateDdeSeries Time-Series Accumulation
  {
    const sampleDaily = [
      { date: '2026-08-01', superLargeNet: 100, largeNet: 100, mainRatio: 5.0, close: 10.0, changePct: 1.0 },
      { date: '2026-08-02', superLargeNet: 200, largeNet: 200, mainRatio: 10.0, close: 10.5, changePct: 5.0 },
      { date: '2026-08-03', superLargeNet: -100, largeNet: -50, mainRatio: -3.0, close: 10.2, changePct: -2.8 },
      { date: '2026-08-04', superLargeNet: 300, largeNet: 200, mainRatio: 12.0, close: 11.0, changePct: 7.8 },
    ];
    const series = calculateDdeSeries(sampleDaily);
    assert(series.length === 4, 'calculateDdeSeries returns 4 items');
    assert(series[0].continuousRedDays === 1, 'Day 1 red count = 1');
    assert(series[1].continuousRedDays === 2, 'Day 2 red count = 2');
    assert(series[2].continuousRedDays === 0, 'Day 3 green resets red count = 0');
    assert(series[3].continuousRedDays === 1, 'Day 4 red count = 1');
    assert(series[3].ddx3d === Number((series[1].ddx + series[2].ddx + series[3].ddx).toFixed(3)), 'ddx3d sum matching last 3 days');
  }


  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 2: DDE Edge API (functions/api/dde.ts)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 2: DDE Edge API (functions/api/dde.ts) ---');

  // 2.1 Fallback when env.DB is absent
  {
    const req = new Request('http://localhost/api/dde?code=600519&days=5', { method: 'GET' });
    const res: any = await ddeOnRequestGet({ request: req, env: {} } as any);
    const json = await res.json();
    assert(json.success === true, 'dde API without DB returns success: true');
    assert(json.source === 'eastmoney_fallback' || json.source === 'empty_fallback', `dde API without DB source is ${json.source}`);
    assert(json.summary && typeof json.summary.ddx === 'number', 'dde API returns summary object');
  }

  // 2.2 D1 Query with Mock DB
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // Insert 15 days of historical data for 600519 into dde_indicators & fund_flow_daily
    for (let day = 1; day <= 15; day++) {
      const dateStr = `2026-08-${day < 10 ? '0' + day : day}`;
      db.prepare(`
        INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, ddy, ddz, main_net_ratio, super_large_net, large_net, medium_net, small_net, ddx_3d, ddx_5d, ddx_10d, red_days_10d, continuous_red_days, control_rating, close_price, change_pct)
        VALUES ('600519', '1.600519', ?, ?, 0.5, 1.0, ?, 50000, 30000, -20000, -60000, 1.5, 2.5, 4.0, ?, ?, '高度控盘', 1800.0, 1.5)
      `).run(dateStr, day * 0.1, day * 1.0, Math.min(day, 10), day);

      db.prepare(`
        INSERT INTO fund_flow_daily (symbol, secid, trade_date, super_large_inflow, super_large_outflow, super_large_amount, large_inflow, large_outflow, large_amount, medium_inflow, medium_outflow, medium_amount, small_inflow, small_outflow, small_amount, main_inflow, retail_inflow, total_turnover, main_net_ratio, close_price, change_pct)
        VALUES ('600519', '1.600519', ?, 100000, 50000, 50000, 50000, 20000, 30000, 20000, 40000, -20000, 10000, 70000, -60000, 80000, -80000, 8000000, ?, 1800.0, 1.5)
      `).run(dateStr, day * 1.0);
    }

    // Query with days=5
    const req = new Request('http://localhost/api/dde?code=600519&days=5', { method: 'GET' });
    const res: any = await ddeOnRequestGet({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    assert(json.success === true, 'D1 query success: true');
    assert(json.source === 'd1', 'D1 query source === d1');
    assert(json.history.length === 5, `D1 query returned ${json.history.length} history items (expected 5)`);

    // CHECK FOR CRITICAL BUG: Did ORDER BY trade_date ASC LIMIT 5 return the OLDEST 5 days (2026-08-01..05) or NEWEST 5 days (2026-08-11..15)?
    const datesReturned = json.history.map((h: any) => h.date);
    console.log(`   [Inspect] Dates returned for days=5:`, datesReturned);
    console.log(`   [Inspect] Latest date in summary:`, json.summary.latestDate);

    const isOldest = datesReturned[0] === '2026-08-01';
    const isNewest = datesReturned[datesReturned.length - 1] === '2026-08-15';

    assert(!isOldest, 'D1 Query Bug Check: query MUST NOT return oldest 5 days (2026-08-01)', `Returned oldest date ${datesReturned[0]}`);
    assert(isNewest, 'D1 Query Check: latest date in history MUST be 2026-08-15', `Latest date in history was ${json.summary.latestDate}`);
  }


  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 3: Dashboard API (type=dde_top & type=dde_signals)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 3: Dashboard API DDE Endpoints ---');

  // 3.1 type=dde_top Live Fallback (No DB)
  {
    const req = new Request('http://localhost/api/dashboard?type=dde_top&limit=5', { method: 'GET' });
    const res: any = await dashboardOnRequestGet({ request: req, env: {} } as any);
    const json = await res.json();
    assert(json.success === true, 'dashboard type=dde_top fallback success');
    assert(json.type === 'dde_top', 'dashboard response type === dde_top');
    assert(Array.isArray(json.data.topBuying), 'json.data.topBuying is array');
    if (json.data.topBuying.length > 0) {
      const first = json.data.topBuying[0];
      assert(typeof first.code === 'string' && typeof first.ddx === 'number' && typeof first.rating === 'string', 'topBuying item conforms to interface contract');
    }
  }

  // 3.2 type=dde_top with D1 DB
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // Insert DDE indicators for today
    const today = '2026-08-11';
    db.prepare(`INSERT INTO watchlist (user_id, symbol, name, secid) VALUES (1, '600519', '贵州茅台', '1.600519')`).run();
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, super_large_net, large_net, main_net_ratio, close_price, change_pct, continuous_red_days, control_rating) VALUES ('600519', '1.600519', ?, 2.5, 100000, 50000, 15.0, 1800.0, 2.0, 4, '高度控盘')`).run(today);
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, super_large_net, large_net, main_net_ratio, close_price, change_pct, continuous_red_days, control_rating) VALUES ('300750', '0.300750', ?, 1.8, 80000, 40000, 10.0, 220.0, 1.5, 3, '高度控盘')`).run(today);
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, super_large_net, large_net, main_net_ratio, close_price, change_pct, continuous_red_days, control_rating) VALUES ('000001', '0.000001', ?, 0.5, 20000, 10000, 3.0, 12.0, 0.5, 1, '中性')`).run(today);

    const req = new Request('http://localhost/api/dashboard?type=dde_top&limit=2', { method: 'GET' });
    const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    assert(json.success === true, 'dashboard type=dde_top D1 query success');
    assert(json.data.topBuying.length === 2, 'type=dde_top limit=2 returned 2 items');
    assert(json.data.topBuying[0].code === '600519' && json.data.topBuying[0].name === '贵州茅台', 'watchlist join returned correct name for 600519');
    assert(json.data.topBuying[0].ddx >= json.data.topBuying[1].ddx, 'topBuying sorted by DDX DESC');
  }

  // 3.3 type=dde_signals Live Fallback (No DB)
  {
    const req = new Request('http://localhost/api/dashboard?type=dde_signals&limit=5&min_red_days=3', { method: 'GET' });
    const res: any = await dashboardOnRequestGet({ request: req, env: {} } as any);
    const json = await res.json();
    assert(json.success === true, 'dashboard type=dde_signals fallback success');
    assert(json.type === 'dde_signals', 'dashboard response type === dde_signals');
    assert(Array.isArray(json.data.signals), 'json.data.signals is array');
  }

  // 3.4 type=dde_signals with D1 DB
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    const today = '2026-08-11';
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, ddx_3d, ddx_5d, continuous_red_days, control_rating) VALUES ('600519', '1.600519', ?, 2.5, 5.0, 8.0, 5, '高度控盘')`).run(today);
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, ddx_3d, ddx_5d, continuous_red_days, control_rating) VALUES ('300750', '0.300750', ?, 1.8, 4.0, 6.0, 3, '高度控盘')`).run(today);
    db.prepare(`INSERT INTO dde_indicators (symbol, secid, trade_date, ddx, ddx_3d, ddx_5d, continuous_red_days, control_rating) VALUES ('000001', '0.000001', ?, 0.5, 1.0, 1.5, 1, '中性')`).run(today);

    // Filter min_red_days=3
    const req = new Request('http://localhost/api/dashboard?type=dde_signals&min_red_days=3', { method: 'GET' });
    const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    assert(json.success === true, 'dashboard type=dde_signals D1 query success');
    assert(json.data.signals.length === 2, 'type=dde_signals min_red_days=3 filtered out symbol 000001 (red_days=1)');
    assert(json.data.signals[0].code === '600519', 'dde_signals sorted by continuous_red_days DESC');
  }


  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 4: Cron Batch SQL Construction (writeDdeAndFundFlow)
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 4: Cron Batch SQL & Persistence ---');

  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // Construct 450 flowRecords and 450 ddeRecords to test batch chunking (> 400 chunk limit)
    const flowRecords: any[] = [];
    const ddeRecords: any[] = [];

    for (let i = 1; i <= 450; i++) {
      const sym = `SYM${i}`;
      flowRecords.push({
        symbol: sym,
        secid: `1.${sym}`,
        trade_date: '2026-08-11',
        super_large_inflow: 1000, super_large_outflow: 500, super_large_amount: 500,
        large_inflow: 800, large_outflow: 300, large_amount: 500,
        medium_inflow: 400, medium_outflow: 200, medium_amount: 200,
        small_inflow: 100, small_outflow: 500, small_amount: -400,
        main_inflow: 1000, retail_inflow: -200, total_turnover: 100000,
        main_net_ratio: 1.0, close_price: 10.0, change_pct: 1.0,
      });

      ddeRecords.push({
        symbol: sym,
        secid: `1.${sym}`,
        trade_date: '2026-08-11',
        ddx: 0.5, ddy: 0.4, ddz: 1.2, main_net_ratio: 1.0,
        super_large_net: 500, large_net: 500, medium_net: 200, small_net: -400,
        ddx_3d: 1.5, ddx_5d: 2.5, ddx_10d: 5.0, red_days_10d: 5, continuous_red_days: 3,
        control_rating: '高度控盘', close_price: 10.0, change_pct: 1.0, float_shares: 200000,
      });
    }

    // Simulate batch execution function logic from cron-worker/src/index.ts writeDdeAndFundFlow
    const stmtFlow = D1.prepare(`
      INSERT OR REPLACE INTO fund_flow_daily
      (symbol, secid, trade_date, super_large_inflow, super_large_outflow, super_large_amount,
       large_inflow, large_outflow, large_amount, medium_inflow, medium_outflow, medium_amount,
       small_inflow, small_outflow, small_amount, main_inflow, retail_inflow, total_turnover,
       main_net_ratio, close_price, change_pct, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    const stmtDde = D1.prepare(`
      INSERT OR REPLACE INTO dde_indicators
      (symbol, secid, trade_date, ddx, ddy, ddz, main_net_ratio, super_large_net, large_net,
       medium_net, small_net, ddx_3d, ddx_5d, ddx_10d, red_days_10d, continuous_red_days,
       control_rating, close_price, change_pct, float_shares, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `);

    const batch: any[] = [];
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

    // Execute chunked batch (chunkSize = 400)
    const chunkSize = 400;
    for (let i = 0; i < batch.length; i += chunkSize) {
      await D1.batch(batch.slice(i, i + chunkSize));
    }

    const flowCount: any = db.prepare('SELECT COUNT(*) as cnt FROM fund_flow_daily').get();
    const ddeCount: any = db.prepare('SELECT COUNT(*) as cnt FROM dde_indicators').get();

    assert(flowCount.cnt === 450, 'Batch SQL inserted all 450 fund_flow_daily records correctly');
    assert(ddeCount.cnt === 450, 'Batch SQL inserted all 450 dde_indicators records correctly');

    // Test UNIQUE constraint REPLACE behavior
    const updatedRecord = {
      symbol: 'SYM1', secid: '1.SYM1', trade_date: '2026-08-11',
      ddx: 3.0, ddy: 2.0, ddz: 5.0, main_net_ratio: 15.0,
      super_large_net: 5000, large_net: 5000, medium_net: 0, small_net: 0,
      ddx_3d: 5.0, ddx_5d: 10.0, ddx_10d: 20.0, red_days_10d: 10, continuous_red_days: 5,
      control_rating: '高度控盘', close_price: 12.0, change_pct: 5.0, float_shares: 200000,
    };

    await D1.batch([
      stmtDde.bind(
        updatedRecord.symbol, updatedRecord.secid, updatedRecord.trade_date, updatedRecord.ddx, updatedRecord.ddy, updatedRecord.ddz, updatedRecord.main_net_ratio, updatedRecord.super_large_net, updatedRecord.large_net, updatedRecord.medium_net, updatedRecord.small_net, updatedRecord.ddx_3d, updatedRecord.ddx_5d, updatedRecord.ddx_10d, updatedRecord.red_days_10d, updatedRecord.continuous_red_days, updatedRecord.control_rating, updatedRecord.close_price, updatedRecord.change_pct, updatedRecord.float_shares
      )
    ]);

    const ddeCountAfterReplace: any = db.prepare('SELECT COUNT(*) as cnt FROM dde_indicators').get();
    const replacedRow: any = db.prepare('SELECT * FROM dde_indicators WHERE symbol = ? AND trade_date = ?').get('SYM1', '2026-08-11');

    assert(ddeCountAfterReplace.cnt === 450, 'INSERT OR REPLACE did not duplicate rows');
    assert(replacedRow.ddx === 3.0 && replacedRow.control_rating === '高度控盘', 'INSERT OR REPLACE successfully updated SYM1 row');
  }

  console.log('\n====================================================');
  console.log(` Summary: ${passedCount} PASSED, ${failedCount} FAILED`);
  console.log('====================================================');

  if (failedCount > 0) {
    console.error('\nFailures details:');
    failures.forEach(f => console.error(` - ${f}`));
  }
}

runEmpiricalSuite().catch((err) => {
  console.error('Fatal error during empirical test run:', err);
  process.exit(1);
});
