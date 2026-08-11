import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { onRequestGet as ddeOnRequestGet } from '../../functions/api/dde.ts';
import { fetchEastmoneyDde } from '../../cron-worker/src/sources/eastmoney-dde.ts';

function createD1Mock(db: DatabaseSync) {
  return {
    prepare(sql: string) {
      let boundArgs: any[] = [];
      const stmtObj = {
        sql,
        get boundArgs() { return boundArgs; },
        bind(...args: any[]) {
          boundArgs = args;
          return stmtObj;
        },
        async all() {
          const results = db.prepare(sql).all(...boundArgs);
          return { results, success: true };
        },
        async run() {
          const info = db.prepare(sql).run(...boundArgs);
          return { success: true, meta: info };
        }
      };
      return stmtObj;
    }
  };
}

function initDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  const schemaSql = fs.readFileSync(path.resolve('schema.sql'), 'utf-8');
  db.exec(schemaSql);
  return db;
}

let passed = 0;
let failed = 0;

function assert(condition: boolean, title: string, detail?: string) {
  if (condition) {
    console.log(`[PASS] ${title}`);
    passed++;
  } else {
    console.error(`[FAIL] ${title}${detail ? `: ${detail}` : ''}`);
    failed++;
  }
}

async function runM2AuditTests() {
  console.log('=== STARTING M2 FORENSIC EMPIRICAL AUDIT TESTS ===\n');

  // -------------------------------------------------------------
  // TEST 1: dde.ts - D1 Sorting & Limit Verification
  // -------------------------------------------------------------
  console.log('--- Test 1: functions/api/dde.ts D1 SQL Query & Sorting ---');
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // Insert 20 daily records with ascending trade_date (2026-01-01 to 2026-01-20)
    for (let i = 1; i <= 20; i++) {
      const dayStr = i < 10 ? `0${i}` : `${i}`;
      const dateStr = `2026-01-${dayStr}`;
      db.prepare(`
        INSERT INTO dde_indicators (
          symbol, secid, trade_date, ddx, ddy, ddz, main_net_ratio,
          super_large_net, large_net, medium_net, small_net,
          ddx_3d, ddx_5d, ddx_10d, red_days_10d, continuous_red_days,
          control_rating, close_price, change_pct, float_shares
        ) VALUES (
          '600519', '1.600519', ?, 0.1, 0.08, 0.5, 2.5,
          1000, 500, -300, -1200,
          0.3, 0.5, 1.0, 5, 2,
          '中性', 1800.0, 1.2, 1200000000
        )
      `).run(dateStr);

      db.prepare(`
        INSERT INTO fund_flow_daily (
          symbol, secid, trade_date, super_large_inflow, super_large_outflow, super_large_amount,
          large_inflow, large_outflow, large_amount, medium_inflow, medium_outflow, medium_amount,
          small_inflow, small_outflow, small_amount, main_inflow, retail_inflow, total_turnover,
          main_net_ratio, close_price, change_pct
        ) VALUES (
          '600519', '1.600519', ?, 1000, 0, 1000,
          500, 0, 500, 0, 300, -300,
          0, 1200, -1200, 1500, -1500, 50000,
          2.5, 1800.0, 1.2
        )
      `).run(dateStr);
    }

    // Request days=5
    const req = new Request('http://localhost/api/dde?code=600519&days=5');
    const res: any = await ddeOnRequestGet({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    assert(json.success === true, 'DDE API returns success: true from D1');
    assert(json.source === 'd1', 'DDE API source is d1');
    assert(Array.isArray(json.history) && json.history.length === 5, 'DDE API returns exactly 5 history records');

    // Expected dates for latest 5 days: 2026-01-16 to 2026-01-20 in ASCENDING order
    const dates = json.history.map((h: any) => h.date);
    assert(dates[0] === '2026-01-16', `Oldest record in 5-day window is 2026-01-16 (actual: ${dates[0]})`);
    assert(dates[4] === '2026-01-20', `Newest record in 5-day window is 2026-01-20 (actual: ${dates[4]})`);
    assert(json.summary.latestDate === '2026-01-20', `Summary latestDate is 2026-01-20 (actual: ${json.summary.latestDate})`);

    // Check chronological ordering (Ascending)
    let isAscending = true;
    for (let i = 1; i < dates.length; i++) {
      if (dates[i] < dates[i - 1]) isAscending = false;
    }
    assert(isAscending, 'DDE API history array is sorted in ascending chronological order');
  }

  // -------------------------------------------------------------
  // TEST 2: dde.ts - Fallback when D1 is missing
  // -------------------------------------------------------------
  console.log('\n--- Test 2: functions/api/dde.ts Fallback when D1 is empty/absent ---');
  {
    const req = new Request('http://localhost/api/dde?code=600519&days=5');
    const res: any = await ddeOnRequestGet({ request: req, env: {} } as any);
    const json = await res.json();

    assert(json.success === true, 'DDE API fallback returns success: true');
    assert(json.source === 'eastmoney_fallback' || json.source === 'empty_fallback', `DDE API fallback source is valid (${json.source})`);
    assert(json.summary !== null, 'DDE API fallback returns non-null summary');
  }

  // -------------------------------------------------------------
  // TEST 3: eastmoney-dde.ts - Float Shares calculation logic
  // -------------------------------------------------------------
  console.log('\n--- Test 3: cron-worker/src/sources/eastmoney-dde.ts Float Shares Calculation ---');
  {
    // Test live call to fetchEastmoneyDde(2)
    try {
      const { flowRecords, ddeRecords } = await fetchEastmoneyDde(2);
      assert(Array.isArray(flowRecords), 'fetchEastmoneyDde returns flowRecords array');
      assert(Array.isArray(ddeRecords), 'fetchEastmoneyDde returns ddeRecords array');

      if (ddeRecords.length > 0) {
        const sampleRecord = ddeRecords[0];
        assert(typeof sampleRecord.float_shares === 'number', 'ddeRecord contains numeric float_shares');
        assert(sampleRecord.float_shares >= 0, `float_shares is non-negative (actual: ${sampleRecord.float_shares})`);
        console.log(`[INFO] Sample DDE record float_shares for ${sampleRecord.symbol}: ${sampleRecord.float_shares}`);
      }
    } catch (err: any) {
      console.warn('[WARN] Network call failed in fetchEastmoneyDde:', err.message);
    }
  }

  // -------------------------------------------------------------
  // VERIFICATION SUMMARY
  // -------------------------------------------------------------
  console.log(`\n=== AUDIT TEST SUMMARY ===`);
  console.log(`Passed assertions: ${passed}`);
  console.log(`Failed assertions: ${failed}`);

  if (failed > 0) {
    process.exit(1);
  }
}

runM2AuditTests().catch((err) => {
  console.error('Audit execution error:', err);
  process.exit(1);
});
