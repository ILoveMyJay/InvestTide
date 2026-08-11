import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { onRequest as eventsOnRequest } from '../../functions/api/events.ts';
import { onRequestGet as dashboardOnRequestGet } from '../../functions/api/dashboard.ts';

// ─── D1 Mock Builder ──────────────────────────────────────────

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
    },
    async batch(stmts: any[]) {
      db.exec('BEGIN TRANSACTION');
      try {
        for (const s of stmts) {
          db.prepare(s.sql).run(...s.boundArgs);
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

let passedTests = 0;
let failedTests = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`[PASS] ${testName}`);
    passedTests++;
  } else {
    console.error(`[FAIL] ${testName}${detail ? `: ${detail}` : ''}`);
    failedTests++;
  }
}

async function runTests() {
  console.log('=== STARTING EMPIRICAL STRESS VERIFICATION ===\n');

  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 1: Fallback Behavior (env.DB absent)
  // ─────────────────────────────────────────────────────────────
  console.log('--- Test Group 1: Fallback Behavior when DB is absent ---');

  // 1.1 events GET fallback
  {
    const req = new Request('http://localhost/api/events', { method: 'GET' });
    const res: any = await eventsOnRequest({ request: req, env: {} } as any);
    const json = await res.json();
    assert(json.success === true, 'events GET fallback returns success: true');
    assert(Array.isArray(json.events) && json.events.length > 0, 'events GET fallback returns SEED_EVENTS');
    assert(Array.isArray(json.calendar) && json.calendar.length > 0, 'events GET fallback returns SEED_CALENDAR');
  }

  // 1.2 events POST fallback (with auth)
  {
    const req = new Request('http://localhost/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Test Event' })
    });
    const res: any = await eventsOnRequest({ request: req, env: {}, data: { userId: 1 } } as any);
    const json = await res.json();
    assert(json.success === true && json.message === 'D1 not bound, operated in fallback', 'events POST fallback returns fallback message');
  }

  // 1.3 events PUT fallback (with auth)
  {
    const req = new Request('http://localhost/api/events?id=evt-001', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Event' })
    });
    const res: any = await eventsOnRequest({ request: req, env: {}, data: { userId: 1 } } as any);
    const json = await res.json();
    assert(json.success === true && json.message === 'D1 not bound, operated in fallback', 'events PUT fallback returns fallback message');
  }

  // 1.4 events DELETE fallback (with auth)
  {
    const req = new Request('http://localhost/api/events?id=evt-001', { method: 'DELETE' });
    const res: any = await eventsOnRequest({ request: req, env: {}, data: { userId: 1 } } as any);
    const json = await res.json();
    assert(json.success === true && json.message === 'D1 not bound, operated in fallback', 'events DELETE fallback returns fallback message');
  }

  // 1.5 dashboard GET fallback for all types
  const dashboardTypes = ['earnings', 'futures', 'macro', 'auto-news', 'cron-logs'];
  for (const type of dashboardTypes) {
    const req = new Request(`http://localhost/api/dashboard?type=${type}`, { method: 'GET' });
    const res: any = await dashboardOnRequestGet({ request: req, env: {} } as any);
    const json = await res.json();
    assert(json.success === true && json.source === 'unbound_fallback', `dashboard GET fallback for type=${type}`);
  }


  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 2: Decoupled Seed Checks in functions/api/events.ts
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 2: Decoupled Seed Checks ---');

  // 2.1 Case A: events empty, calendar_events HAS data
  {
    const db = initDb();
    const D1 = createD1Mock(db);
    // Insert 1 custom calendar event into DB
    db.prepare(`INSERT INTO calendar_events (id, date, time, event, country, importance) VALUES ('custom-cal-1', '2026-09-01', '10:00', 'Custom Calendar Event', 'CN', 'high')`).run();

    const req = new Request('http://localhost/api/events', { method: 'GET' });
    const res: any = await eventsOnRequest({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    // Check DB state
    const eventsInDb: any[] = db.prepare('SELECT * FROM events').all();
    const calendarInDb: any[] = db.prepare('SELECT * FROM calendar_events').all();

    assert(eventsInDb.length > 0, 'Case A: events table was seeded');
    assert(calendarInDb.length === 1 && calendarInDb[0].id === 'custom-cal-1', 'Case A: calendar_events table was NOT re-seeded (retained only custom item)', `calendar length=${calendarInDb.length}`);
    assert(json.calendar.length === 1 && json.calendar[0].id === 'custom-cal-1', 'Case A: API response returned only custom calendar event');
  }

  // 2.2 Case B: calendar_events empty, events HAS data
  {
    const db = initDb();
    const D1 = createD1Mock(db);
    // Insert 1 custom event into DB
    db.prepare(`INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic) VALUES ('custom-evt-1', 'Custom Event Title', '12:00', '2026-09-01', 'capex', 'positive', 5, 'Summary', 'Logic')`).run();

    const req = new Request('http://localhost/api/events', { method: 'GET' });
    const res: any = await eventsOnRequest({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    // Check DB state
    const eventsInDb: any[] = db.prepare('SELECT * FROM events').all();
    const calendarInDb: any[] = db.prepare('SELECT * FROM calendar_events').all();

    assert(calendarInDb.length > 0, 'Case B: calendar_events table was seeded');
    assert(eventsInDb.length === 1 && eventsInDb[0].id === 'custom-evt-1', 'Case B: events table was NOT re-seeded (retained only custom item)', `events length=${eventsInDb.length}`);
    assert(json.events.length === 1 && json.events[0].id === 'custom-evt-1', 'Case B: API response returned only custom event');
  }

  // 2.3 Case C: Both events and calendar_events empty
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    const req = new Request('http://localhost/api/events', { method: 'GET' });
    const res: any = await eventsOnRequest({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    const eventsInDb: any[] = db.prepare('SELECT * FROM events').all();
    const calendarInDb: any[] = db.prepare('SELECT * FROM calendar_events').all();

    assert(eventsInDb.length === 12, 'Case C: events table seeded with 12 items');
    assert(calendarInDb.length === 5, 'Case C: calendar_events table seeded with 5 items');
    assert(json.events.length === 12 && json.calendar.length === 5, 'Case C: API response contains both seeded datasets');
  }

  // 2.4 Case D: Both events and calendar_events HAVE custom data
  {
    const db = initDb();
    const D1 = createD1Mock(db);
    db.prepare(`INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic) VALUES ('c-evt-1', 'Title', '12:00', '2026-09-01', 'capex', 'positive', 5, 'Summary', 'Logic')`).run();
    db.prepare(`INSERT INTO calendar_events (id, date, time, event, country, importance) VALUES ('c-cal-1', '2026-09-01', '10:00', 'Event', 'CN', 'high')`).run();

    const req = new Request('http://localhost/api/events', { method: 'GET' });
    const res: any = await eventsOnRequest({ request: req, env: { DB: D1 } } as any);
    const json = await res.json();

    const eventsInDb: any[] = db.prepare('SELECT * FROM events').all();
    const calendarInDb: any[] = db.prepare('SELECT * FROM calendar_events').all();

    assert(eventsInDb.length === 1 && eventsInDb[0].id === 'c-evt-1', 'Case D: events not re-seeded');
    assert(calendarInDb.length === 1 && calendarInDb[0].id === 'c-cal-1', 'Case D: calendar_events not re-seeded');
  }


  // ─────────────────────────────────────────────────────────────
  // TEST GROUP 3: SQL Query Correctness & Schema Alignment
  // ─────────────────────────────────────────────────────────────
  console.log('\n--- Test Group 3: SQL Query Correctness & Schema Alignment ---');

  // 3.1 Verify CRUD operations on events & calendar_events
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // POST add-calendar
    const calPostReq = new Request('http://localhost/api/events?action=add-calendar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: '2026-09-10', time: '14:00', event: 'CPI Release', country: 'US', importance: 'high', forecast: '2.4%', previous: '2.5%' })
    });
    const calPostRes: any = await eventsOnRequest({ request: calPostReq, env: { DB: D1 }, data: { userId: 1 } } as any);
    const calPostJson = await calPostRes.json();
    assert(calPostJson.success === true && calPostJson.id.startsWith('cal-'), 'POST add-calendar succeeds');

    // POST add event
    const evtPostReq = new Request('http://localhost/api/events', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'New Rate Cut Announcement',
        time: '2026-09-17 02:00',
        date: '2026-09-17',
        category: 'fomc',
        impact: 'positive',
        score: 5,
        summary: 'Fed cuts 25bp',
        transmissionLogic: 'Lower rates boost stock valuations',
        relatedStocks: ['AAPL', 'MSFT'],
        benefitedSectors: ['Tech', 'Real Estate']
      })
    });
    const evtPostRes: any = await eventsOnRequest({ request: evtPostReq, env: { DB: D1 }, data: { userId: 1 } } as any);
    const evtPostJson = await evtPostRes.json();
    assert(evtPostJson.success === true && evtPostJson.id.startsWith('evt-'), 'POST add event succeeds');
    const newEvtId = evtPostJson.id;

    // PUT update event
    const evtPutReq = new Request(`http://localhost/api/events?id=${newEvtId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'Updated Rate Cut Title', score: 4 })
    });
    const evtPutRes: any = await eventsOnRequest({ request: evtPutReq, env: { DB: D1 }, data: { userId: 1 } } as any);
    const evtPutJson = await evtPutRes.json();
    assert(evtPutJson.success === true, 'PUT update event succeeds');

    // Verify updated title in DB
    const updatedRow: any = db.prepare('SELECT * FROM events WHERE id = ?').get(newEvtId);
    assert(updatedRow && updatedRow.title === 'Updated Rate Cut Title' && updatedRow.score === 4, 'PUT updated row values correctly in DB');

    // DELETE calendar event
    const calDelReq = new Request(`http://localhost/api/events?action=delete-calendar&id=${calPostJson.id}`, { method: 'DELETE' });
    const calDelRes: any = await eventsOnRequest({ request: calDelReq, env: { DB: D1 }, data: { userId: 1 } } as any);
    const calDelJson = await calDelRes.json();
    assert(calDelJson.success === true, 'DELETE calendar event succeeds');

    // DELETE event
    const evtDelReq = new Request(`http://localhost/api/events?id=${newEvtId}`, { method: 'DELETE' });
    const evtDelRes: any = await eventsOnRequest({ request: evtDelReq, env: { DB: D1 }, data: { userId: 1 } } as any);
    const evtDelJson = await evtDelRes.json();
    assert(evtDelJson.success === true, 'DELETE event succeeds');
  }

  // 3.2 Verify dashboard.ts queries & transformations with real D1 data
  {
    const db = initDb();
    const D1 = createD1Mock(db);

    // Insert sample earnings data
    db.prepare(`INSERT INTO earnings_tracker (symbol, company_name, report_date, eps_estimate, eps_actual, revenue_estimate, revenue_actual, status) VALUES ('NVDA', 'NVIDIA Corp', '2026-08-27', 0.65, 0.68, 30.0, 31.2, 'upcoming')`).run();

    // Insert sample futures positioning data
    db.prepare(`INSERT INTO futures_positioning (trade_date, contract_code, member_name, long_volume, short_volume, net_position, long_change, short_change) VALUES ('2026-08-06', 'IF2609', '中信期货', 15000, 12000, 3000, 500, -200)`).run();
    db.prepare(`INSERT INTO futures_positioning (trade_date, contract_code, member_name, long_volume, short_volume, net_position, long_change, short_change) VALUES ('2026-08-05', 'IF2609', '中信期货', 14500, 12200, 2300, 300, 100)`).run();

    // Insert sample macro indicators data
    db.prepare(`INSERT INTO macro_indicators (indicator_type, data_json, period) VALUES ('fedwatch', '{"meetingDate":"2026-09-17","cut25bp":80,"cut50bp":10,"holdRate":10,"comment":"FedWatch Test"}', '2026-09-17')`).run();
    db.prepare(`INSERT INTO macro_indicators (indicator_type, data_json, period) VALUES ('pce', '{"latest":2.5,"previous":2.6,"target":2.0}', '2026-07')`).run();

    // Insert sample auto_events data
    db.prepare(`INSERT INTO auto_events (id, title, content, source, source_url, published_at, category, relevance_score, keywords, impact, is_promoted) VALUES ('auto-001', 'Auto Event 1', 'Content 1', 'wallstreetcn', 'https://example.com', '2026-08-07 10:00:00', 'fomc', 85, '["FED", "Rate"]', 'positive', 1)`).run();

    // Insert sample cron_logs data
    db.prepare(`INSERT INTO cron_logs (run_at, sources_fetched, events_added, events_filtered, duration_ms) VALUES ('2026-08-07 10:00:00', 'wallstreetcn,cls', 2, 10, 450)`).run();

    // Test dashboard type=earnings
    {
      const req = new Request('http://localhost/api/dashboard?type=earnings', { method: 'GET' });
      const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
      const json = await res.json();
      assert(json.success === true && json.data.length === 1, 'dashboard type=earnings query success');
      const item = json.data[0];
      assert(item.company === 'NVIDIA Corp' && item.earningsDate === '2026-08-27' && item.epsEstimate === 0.65, 'dashboard type=earnings mapping (company, earningsDate, epsEstimate)');
    }

    // Test dashboard type=futures
    {
      const req = new Request('http://localhost/api/dashboard?type=futures', { method: 'GET' });
      const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
      const json = await res.json();
      assert(json.success === true, 'dashboard type=futures query success');
      assert(Array.isArray(json.data.contracts) && json.data.contracts.length === 1, 'futures contracts filtered to latest trade_date');
      assert(json.data.contracts[0].code === 'IF2609' && json.data.contracts[0].netPosition === 3000, 'futures contract properties correctly mapped');
      assert(Array.isArray(json.data.trendData) && json.data.trendData.length === 2, 'futures trendData contains aggregated dates');
      assert(json.data.trendData[0].date === '2026-08-05' && json.data.trendData[1].date === '2026-08-06', 'futures trendData sorted ascending');
    }

    // Test dashboard type=macro
    {
      const req = new Request('http://localhost/api/dashboard?type=macro', { method: 'GET' });
      const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
      const json = await res.json();
      assert(json.success === true, 'dashboard type=macro query success');
      assert(json.data.fedWatch.cut25bp === 80, 'macro fedWatch parsed correctly');
      assert(json.data.pce.latest === 2.5, 'macro pce parsed correctly');
    }

    // Test dashboard type=auto-news
    {
      const req = new Request('http://localhost/api/dashboard?type=auto-news', { method: 'GET' });
      const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
      const json = await res.json();
      assert(json.success === true && json.data.length === 1, 'dashboard type=auto-news query success');
      const news = json.data[0];
      assert(news.score === 85 && news.publishedAt === '2026-08-07 10:00:00' && Array.isArray(news.keywords) && news.keywords[0] === 'FED', 'auto-news properties and keywords JSON array correctly mapped');
    }

    // Test dashboard type=cron-logs
    {
      const req = new Request('http://localhost/api/dashboard?type=cron-logs', { method: 'GET' });
      const res: any = await dashboardOnRequestGet({ request: req, env: { DB: D1 } } as any);
      const json = await res.json();
      assert(json.success === true && json.data.length === 1, 'dashboard type=cron-logs query success');
      assert(json.data[0].sources_fetched === 'wallstreetcn,cls', 'cron-logs row returned correctly');
    }
  }

  console.log(`\n=== VERIFICATION SUMMARY ===`);
  console.log(`Passed: ${passedTests}`);
  console.log(`Failed: ${failedTests}`);

  if (failedTests > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Test execution error:', err);
  process.exit(1);
});
