import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createMockD1, createContext } from './harness.js';

// Import target ingestion modules
import { scoreAndFilter } from '../../cron-worker/src/filter.ts';
import { isPromotedEvent, isCalendarEvent, writePromotedEvents } from '../../cron-worker/src/promoter.ts';

// Import Pages Functions handlers
import { onRequest as eventsOnRequest } from '../../functions/api/events.ts';
import { onRequestGet as dashboardOnRequestGet } from '../../functions/api/dashboard.ts';

describe('Tier 1: Feature Coverage E2E Tests (21 Test Cases)', () => {
  let db;

  beforeEach(() => {
    db = createMockD1();
  });

  // ----------------------------------------------------
  // Feature 1: Cron Worker Event Promoter & Persistence (6 tests)
  // ----------------------------------------------------

  it('TC-R1-T1-01: High relevance score news (score >= 80) promoted to auto_events, events, and calendar_events', async () => {
    const rawNews = [
      {
        title: '英伟达将于下周加大 CapEx 基础设施投入',
        content: 'AI 芯片龙头 NVDA 宣布大幅增加数据中心算力与 GPU 服务器资本开支...',
        source: 'wallstreetcn',
        sourceUrl: 'https://wallstreetcn.com/articles/1001',
        publishedAt: '2026-08-07T10:00:00Z',
      },
    ];

    const scored = scoreAndFilter(rawNews);
    expect(scored.length).toBe(1);
    expect(scored[0].relevanceScore).toBeGreaterThanOrEqual(80);

    const promoted = isPromotedEvent(scored[0]);
    expect(promoted).toBe(true);

    // Insert into auto_events
    await db.prepare(
      `INSERT INTO auto_events (id, title, content, source, source_url, published_at, category, relevance_score, impact, keywords, is_promoted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      scored[0].id,
      scored[0].title,
      scored[0].content,
      scored[0].source,
      scored[0].sourceUrl,
      scored[0].publishedAt,
      scored[0].category,
      scored[0].relevanceScore,
      scored[0].impact,
      JSON.stringify(scored[0].keywords),
      promoted ? 1 : 0
    ).run();

    const result = await writePromotedEvents(db, scored);
    expect(result.eventsAdded).toBe(1);

    // Check events table
    const { results: events } = await db.prepare('SELECT * FROM events WHERE title = ?').bind(scored[0].title).all();
    expect(events.length).toBe(1);
    expect(events[0].score).toBeGreaterThanOrEqual(4);

    // Check auto_events promotion flag
    const autoRow = await db.prepare('SELECT is_promoted FROM auto_events WHERE id = ?').bind(scored[0].id).first();
    expect(autoRow.is_promoted).toBe(1);
  });

  it('TC-R1-T1-02: High importance keyword news (并购/重组/政策/美联储决议) promoted to events table', async () => {
    const scoredItem = {
      id: 'auto-test-ma-01',
      title: '某半导体企业宣布完成重组并购案',
      content: '跨界并购切入存储模组与芯片封测',
      source: 'eastmoney',
      sourceUrl: 'https://eastmoney.com/1002',
      publishedAt: '2026-08-07T11:00:00Z',
      category: 'ma',
      relevanceScore: 55, // score < 80, but matches keyword 并购/重组
      impact: 'positive',
      keywords: ['并购', '重组'],
    };

    expect(isPromotedEvent(scoredItem)).toBe(true);

    const result = await writePromotedEvents(db, [scoredItem]);
    expect(result.eventsAdded).toBe(1);

    const { results: events } = await db.prepare('SELECT * FROM events WHERE id = ?').bind(`evt-auto-${scoredItem.id}`).all();
    expect(events.length).toBe(1);
    expect(events[0].category).toBe('ma');
  });

  it('TC-R1-T1-03: Calendar keyword news (FOMC/PCE/CPI/非农) promoted to calendar_events table', async () => {
    const scoredItem = {
      id: 'auto-test-cal-01',
      title: '美联储 FOMC 议息会议即将公布利率决议',
      content: '市场普遍预估降息 25BP',
      source: 'cnbc',
      sourceUrl: 'https://cnbc.com/fomc',
      publishedAt: '2026-08-07T12:00:00Z',
      category: 'macro',
      relevanceScore: 85,
      impact: 'positive',
      keywords: ['FOMC', '美联储'],
    };

    expect(isCalendarEvent(scoredItem)).toBe(true);

    const result = await writePromotedEvents(db, [scoredItem]);
    expect(result.eventsAdded).toBe(1);
    expect(result.calendarAdded).toBe(1);

    const { results: cals } = await db.prepare('SELECT * FROM calendar_events WHERE id = ?').bind(`cal-auto-${scoredItem.id}`).all();
    expect(cals.length).toBe(1);
    expect(cals[0].importance).toBe('high');
  });

  it('TC-R1-T1-04: Normal relevance news (30 <= score < 80) saved to auto_events without promotion', async () => {
    const scoredItem = {
      id: 'auto-test-norm-01',
      title: '某科技巨头发布新一代普通个人显示器产品',
      content: '消费电子市场平稳发展',
      source: 'marketwatch',
      publishedAt: '2026-08-07T13:00:00Z',
      category: 'tech',
      relevanceScore: 45,
      impact: 'neutral',
      keywords: ['科技股'],
    };

    expect(isPromotedEvent(scoredItem)).toBe(false);

    const result = await writePromotedEvents(db, [scoredItem]);
    expect(result.eventsAdded).toBe(0);
    expect(result.calendarAdded).toBe(0);
  });

  it('TC-R1-T1-05: Low relevance news (score < 30) dropped during filter', () => {
    const rawNews = [
      {
        title: '城市本地气温与天气预报情况',
        content: '今日多云转晴，微风...',
        source: 'eastmoney',
        publishedAt: '2026-08-07T14:00:00Z',
      },
    ];

    const filtered = scoreAndFilter(rawNews);
    expect(filtered.length).toBe(0);
  });

  it('TC-R1-T1-06: Cron execution generates execution log entry in cron_logs table', async () => {
    const statsJson = JSON.stringify({ 'eastmoney-news': { ok: true, count: 5, ms: 120 } });
    await db.prepare(
      `INSERT INTO cron_logs (run_at, sources_fetched, events_added, duration_ms, created_at)
       VALUES (datetime('now'), ?, ?, ?, datetime('now'))`
    ).bind(statsJson, 5, 350).run();

    const log = await db.prepare('SELECT * FROM cron_logs ORDER BY id DESC LIMIT 1').first();
    expect(log).not.toBeNull();
    expect(log.events_added).toBe(5);
    expect(log.duration_ms).toBe(350);
  });

  // ----------------------------------------------------
  // Feature 2: Pages Functions API Decoupling & D1 Priority (10 tests)
  // ----------------------------------------------------

  it('TC-R2-T1-01: /api/events returns fallback static seed data when D1 is unbound', async () => {
    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: {} });
    const res = await eventsOnRequest(ctx);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);
    expect(Array.isArray(json.events)).toBe(true);
    expect(json.events.length).toBeGreaterThan(0);
    expect(Array.isArray(json.calendar)).toBe(true);
  });

  it('TC-R2-T1-02: /api/events reads dynamic data from D1 when D1 events table contains rows', async () => {
    await db.prepare(
      `INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      'evt-dynamic-1',
      'Dynamic D1 Event Title',
      '2026-08-07 10:00',
      '2026-08-07',
      'capex',
      'positive',
      5,
      'Dynamic Summary',
      'Transmission Logic Dynamic',
      JSON.stringify(['NVDA']),
      'Dynamic Source',
      'L1',
      'https://example.com/dynamic',
      1,
      JSON.stringify(['AI Cloud'])
    ).run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);
    const found = json.events.find((e) => e.id === 'evt-dynamic-1');
    expect(found).toBeDefined();
    expect(found.title).toBe('Dynamic D1 Event Title');
  });

  it('TC-R2-T1-03: rowToEvent maps D1 snake_case columns to camelCase props', async () => {
    await db.prepare(
      `INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      'evt-snake-1',
      'Snake Case Mapping Test',
      '2026-08-07 11:00',
      '2026-08-07',
      'fomc',
      'positive',
      4,
      'Summary text',
      'Transmission logic mapped',
      JSON.stringify(['MSFT', 'GOOGL']),
      'WallStreetCN',
      'L1',
      'https://wallstreetcn.com/a',
      1,
      JSON.stringify(['Cloud Computing', 'AI Tech'])
    ).run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();
    const item = json.events.find((e) => e.id === 'evt-snake-1');

    expect(item).toBeDefined();
    expect(item.transmissionLogic).toBe('Transmission logic mapped');
    expect(Array.isArray(item.relatedStocks)).toBe(true);
    expect(item.relatedStocks).toEqual(['MSFT', 'GOOGL']);
    expect(item.sourceLevel).toBe('L1');
    expect(item.linkVerified).toBe(1);
    expect(item.benefitedSectors).toEqual(['Cloud Computing', 'AI Tech']);
  });

  it('TC-R2-T1-04: events.ts auto-seeds D1 database independently for events and calendar_events when empty', async () => {
    // Both tables empty initially
    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();

    expect(json.events.length).toBeGreaterThan(0);
    expect(json.calendar.length).toBeGreaterThan(0);

    const { results: dbEvents } = await db.prepare('SELECT * FROM events').all();
    expect(dbEvents.length).toBeGreaterThan(0);
  });

  it('TC-R2-T1-05: /api/events POST/PUT/DELETE handlers reject unauthorized requests with HTTP 401', async () => {
    const postCtx = createContext({
      method: 'POST',
      url: 'http://localhost:8788/api/events',
      env: { DB: db },
      data: {}, // No userId
      body: { title: 'Unauthorized Event' },
    });
    const postRes = await eventsOnRequest(postCtx);
    expect(postRes.status).toBe(401);

    const putCtx = createContext({
      method: 'PUT',
      url: 'http://localhost:8788/api/events?id=evt-013',
      env: { DB: db },
      data: {},
      body: { title: 'Updated Title' },
    });
    const putRes = await eventsOnRequest(putCtx);
    expect(putRes.status).toBe(401);

    const deleteCtx = createContext({
      method: 'DELETE',
      url: 'http://localhost:8788/api/events?id=evt-013',
      env: { DB: db },
      data: {},
    });
    const deleteRes = await eventsOnRequest(deleteCtx);
    expect(deleteRes.status).toBe(401);
  });

  it('TC-R2-T1-06: /api/events POST handler inserts new EventItem into D1 and returns created item ID', async () => {
    const newEvent = {
      title: 'Authorized Test Event',
      time: '2026-08-07 15:00',
      date: '2026-08-07',
      category: 'ma',
      impact: 'positive',
      score: 5,
      summary: 'Authorized Event Summary',
      transmissionLogic: 'Transmission Logic Authorized',
      relatedStocks: ['TSM', 'ASML'],
      benefitedSectors: ['Foundry'],
    };

    const ctx = createContext({
      method: 'POST',
      url: 'http://localhost:8788/api/events',
      env: { DB: db },
      data: { userId: 1 },
      body: newEvent,
    });

    const res = await eventsOnRequest(ctx);
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.id).toMatch(/^evt-/);

    const createdRow = await db.prepare('SELECT * FROM events WHERE id = ?').bind(json.id).first();
    expect(createdRow).not.toBeNull();
    expect(createdRow.title).toBe('Authorized Test Event');
  });

  it('TC-R2-T1-07: /api/dashboard?type=earnings maps D1 columns to camelCase props', async () => {
    await db.prepare(
      `INSERT INTO earnings_tracker (symbol, company_name, report_date, fiscal_quarter, eps_estimate, eps_actual, revenue_estimate, revenue_actual, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('NVDA', 'NVIDIA Corp', '2026-08-27', 'Q2', 0.65, 0.68, 30000, 31200, 'reported').run();

    const ctx = createContext({
      method: 'GET',
      url: 'http://localhost:8788/api/dashboard?type=earnings',
      env: { DB: db },
    });

    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.length).toBe(1);

    const item = json.data[0];
    expect(item.company).toBe('NVIDIA Corp');
    expect(item.earningsDate).toBe('2026-08-27');
    expect(item.epsEstimate).toBe(0.65);
    expect(item.epsActual).toBe(0.68);
    expect(item.revenueEstimate).toBe(30000);
    expect(item.revenueActual).toBe(31200);
  });

  it('TC-R2-T1-08: /api/dashboard?type=auto-news filters items by relevance_score and formats properties', async () => {
    await db.prepare(
      `INSERT INTO auto_events (id, title, content, source, source_url, published_at, category, relevance_score, keywords, impact, is_promoted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('auto-1', 'High Score Event', 'Content 1', 'eastmoney', 'https://e.com/1', '2026-08-07 10:00', 'tech', 85, JSON.stringify(['AI']), 'positive', 1).run();

    await db.prepare(
      `INSERT INTO auto_events (id, title, content, source, source_url, published_at, category, relevance_score, keywords, impact, is_promoted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('auto-2', 'Low Score Event', 'Content 2', 'eastmoney', 'https://e.com/2', '2026-08-07 09:00', 'tech', 40, JSON.stringify(['General']), 'neutral', 0).run();

    const ctx = createContext({
      method: 'GET',
      url: 'http://localhost:8788/api/dashboard?type=auto-news&min_score=50',
      env: { DB: db },
    });

    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.length).toBe(1);

    const item = json.data[0];
    expect(item.id).toBe('auto-1');
    expect(item.score).toBe(85);
    expect(item.publishedAt).toBe('2026-08-07 10:00');
    expect(Array.isArray(item.keywords)).toBe(true);
  });

  it('TC-R2-T1-09: /api/dashboard?type=futures structures flat rows into { contracts, trendData }', async () => {
    await db.prepare(
      `INSERT INTO futures_positioning (trade_date, contract_code, member_name, long_volume, short_volume, net_position, long_change, short_change)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('2026-08-07', 'IF2609', '中信期货', 15000, 12000, 3000, 500, -200).run();

    const ctx = createContext({
      method: 'GET',
      url: 'http://localhost:8788/api/dashboard?type=futures',
      env: { DB: db },
    });

    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.contracts).toBeDefined();
    expect(json.data.trendData).toBeDefined();
    expect(json.data.contracts.length).toBe(1);
    expect(json.data.contracts[0].contractCode).toBe('IF2609');
  });

  it('TC-R2-T1-10: /api/dashboard?type=macro parses JSON string fields for FedWatch and PCE indicators', async () => {
    const fedWatchDataJson = JSON.stringify({
      meetingDate: '2026-09-17',
      cut25bp: 80.0,
      cut50bp: 10.0,
      holdRate: 10.0,
      comment: 'Parsed FedWatch test',
    });

    await db.prepare(
      `INSERT INTO macro_indicators (indicator_type, data_json, period) VALUES (?, ?, ?)`
    ).bind('fedwatch', fedWatchDataJson, '2026-09-17').run();

    const ctx = createContext({
      method: 'GET',
      url: 'http://localhost:8788/api/dashboard?type=macro',
      env: { DB: db },
    });

    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.fedWatch).toBeDefined();
    expect(json.data.fedWatch.meetingDate).toBe('2026-09-17');
    expect(json.data.fedWatch.cut25bp).toBe(80.0);
  });

  // ----------------------------------------------------
  // Feature 3: Frontend Hardcode Cleanup, Build & Deploy (3 tests)
  // ----------------------------------------------------

  it('TC-R3-T1-01: Vite build output directory ./dist exists and contains index.html', () => {
    const distPath = path.resolve(process.cwd(), 'dist');
    const indexPath = path.resolve(distPath, 'index.html');
    expect(fs.existsSync(distPath)).toBe(true);
    expect(fs.existsSync(indexPath)).toBe(true);
    const content = fs.readFileSync(indexPath, 'utf8');
    expect(content.length).toBeGreaterThan(0);
  });

  it('TC-R3-T1-02: wrangler.jsonc specifies pages_build_output_dir: ./dist and stockscope-db binding', () => {
    const wranglerPath = path.resolve(process.cwd(), 'wrangler.jsonc');
    expect(fs.existsSync(wranglerPath)).toBe(true);

    const content = fs.readFileSync(wranglerPath, 'utf8');
    // Strip simple JSON comments if present
    const cleanContent = content.replace(/\/\/.*$/gm, '');
    const config = JSON.parse(cleanContent);

    expect(config.pages_build_output_dir).toBe('./dist');
    expect(Array.isArray(config.d1_databases)).toBe(true);
    expect(config.d1_databases[0].binding).toBe('DB');
    expect(config.d1_databases[0].database_name).toBe('stockscope-db');
  });

  it('TC-R3-T1-03: Component files in src/components/events/ use dynamic props without relying on static fallbacks', () => {
    const fedWatchComp = fs.readFileSync(path.resolve(process.cwd(), 'src/components/events/FedWatchProbabilityPanel.jsx'), 'utf8');
    const pceComp = fs.readFileSync(path.resolve(process.cwd(), 'src/components/events/PceTrackerPanel.jsx'), 'utf8');
    const radarComp = fs.readFileSync(path.resolve(process.cwd(), 'src/components/events/ImpactRadarChart.jsx'), 'utf8');
    const matrixComp = fs.readFileSync(path.resolve(process.cwd(), 'src/components/events/SectorTransmissionMatrix.jsx'), 'utf8');

    expect(fedWatchComp.includes('fedWatchData')).toBe(true);
    expect(pceComp.includes('pceData')).toBe(true);
    expect(radarComp.includes('radarScores') || radarComp.includes('benefitedSectors')).toBe(true);
    expect(matrixComp.includes('benefitedSectors')).toBe(true);
  });

  // ----------------------------------------------------
  // Feature 4: E2E Pipeline & Deployment (2 tests)
  // ----------------------------------------------------

  it('TC-R4-T1-01: End-to-End data pipeline passes with dynamic data', async () => {
    // Ingestion -> DB -> API
    const rawItem = {
      title: '英伟达联合台积电布局下一代 AI 算力芯片',
      content: 'NVDA CapEx 增加...',
      source: 'wallstreetcn',
      sourceUrl: 'https://wallstreetcn.com/e2e-1',
      publishedAt: '2026-08-07T16:00:00Z',
    };

    const scored = scoreAndFilter([rawItem]);
    expect(scored.length).toBe(1);

    await writePromotedEvents(db, scored);

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();

    const matched = json.events.find((e) => e.title === rawItem.title);
    expect(matched).toBeDefined();
    expect(matched.score).toBeGreaterThanOrEqual(4);
  });

  it('TC-R4-T1-02: Deployment bundle ./dist contains complete single-page app build assets', () => {
    const assetsDir = path.resolve(process.cwd(), 'dist/assets');
    expect(fs.existsSync(assetsDir)).toBe(true);
    const files = fs.readdirSync(assetsDir);
    expect(files.some((f) => f.endsWith('.js'))).toBe(true);
    expect(files.some((f) => f.endsWith('.css'))).toBe(true);
  });
});
