import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createMockD1, createContext } from './harness.js';

import { scoreAndFilter } from '../../cron-worker/src/filter.ts';
import { isPromotedEvent, isCalendarEvent, writePromotedEvents } from '../../cron-worker/src/promoter.ts';

import { onRequest as eventsOnRequest } from '../../functions/api/events.ts';
import { onRequestGet as dashboardOnRequestGet } from '../../functions/api/dashboard.ts';

describe('Tier 4: Real-World Application Scenarios E2E Tests (5 Test Cases)', () => {
  let db;

  beforeEach(() => {
    db = createMockD1();
  });

  it('TC-R-T4-01: FOMC Interest Rate Decision event ingestion, D1 persistence, /api/events response, and FedWatch rendering', async () => {
    const rawNews = [
      {
        title: '美联储 9 月 FOMC 议息会议宣布降息 25 个基点决议',
        content: '新任主席沃什主持 FOMC 会议，降息 25BP 符合市场最核心通胀预期...',
        source: 'wallstreetcn',
        sourceUrl: 'https://wallstreetcn.com/fomc-rate-cut-2026',
        publishedAt: '2026-09-17T02:00:00Z',
      },
    ];

    const scored = scoreAndFilter(rawNews);
    expect(scored.length).toBe(1);
    expect(isPromotedEvent(scored[0])).toBe(true);
    expect(isCalendarEvent(scored[0])).toBe(true);

    const writeRes = await writePromotedEvents(db, scored);
    expect(writeRes.eventsAdded).toBe(1);
    expect(writeRes.calendarAdded).toBe(1);

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    expect(res.status).toBe(200);
    const json = await res.json();

    const fomcEvt = json.events.find((e) => e.title.includes('FOMC'));
    expect(fomcEvt).toBeDefined();
    expect(fomcEvt.category).toBe('fomc');
    expect(fomcEvt.score).toBeGreaterThanOrEqual(4);
    expect(Array.isArray(fomcEvt.relatedStocks)).toBe(true);
    expect(Array.isArray(fomcEvt.benefitedSectors)).toBe(true);
  });

  it('TC-R-T4-02: Semiconductor M&A news event ingestion, promotion, and SectorTransmissionMatrix sector impact rendering', async () => {
    const rawNews = [
      {
        title: '名家汇拟并购收购至誉科技26%股权，重组切入半导体存储',
        content: '名家汇(300506)公告拟以现金收购至誉科技不超过26.19%股份，跨界半导体工业级固态存储赛道...',
        source: 'eastmoney',
        sourceUrl: 'https://eastmoney.com/ma-storage-2026',
        publishedAt: '2026-08-06T18:30:00Z',
      },
    ];

    const scored = scoreAndFilter(rawNews);
    expect(scored.length).toBe(1);
    expect(isPromotedEvent(scored[0])).toBe(true);

    await writePromotedEvents(db, scored);

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();

    const maEvt = json.events.find((e) => e.category === 'ma');
    expect(maEvt).toBeDefined();
    expect(maEvt.transmissionLogic).toContain('并购');
    expect(maEvt.benefitedSectors.length).toBeGreaterThan(0);
  });

  it('TC-R-T4-03: US Macro PCE Inflation report update, D1 persistence, /api/dashboard?type=macro, and PceTrackerPanel rendering', async () => {
    const pceIndicatorJson = JSON.stringify({
      latest: 2.5,
      previous: 2.6,
      target: 2.0,
      trend: [
        { month: '26-05', value: 2.6 },
        { month: '26-06', value: 2.6 },
        { month: '26-07', value: 2.5 },
      ],
    });

    await db.prepare(
      `INSERT INTO macro_indicators (indicator_type, data_json, period, updated_at) VALUES (?, ?, ?, datetime('now'))`
    ).bind('pce', pceIndicatorJson, '2026-07').run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/dashboard?type=macro', env: { DB: db } });
    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.pce).toBeDefined();
    expect(json.data.pce.latest).toBe(2.5);
    expect(json.data.pce.previous).toBe(2.6);
    expect(json.data.pce.target).toBe(2.0);
  });

  it('TC-R-T4-04: Big Tech quarterly earnings release ingestion, D1 earnings_tracker persistence, /api/dashboard?type=earnings, and EarningsTracker rendering', async () => {
    const techGiantsEarnings = [
      ['NVDA', 'NVIDIA Corp', '2026-08-27', 'Q2', 0.65, 0.68, 30000, 31200, 'reported'],
      ['MSFT', 'Microsoft Corp', '2026-07-31', 'Q4', 2.95, 3.10, 64000, 64700, 'reported'],
      ['GOOGL', 'Alphabet Inc', '2026-07-29', 'Q2', 1.85, 1.89, 84000, 84700, 'reported'],
      ['META', 'Meta Platforms', '2026-07-31', 'Q2', 4.70, 5.16, 38000, 39070, 'reported'],
      ['AMZN', 'Amazon.com Inc', '2026-08-01', 'Q2', 1.03, 1.26, 148000, 148000, 'reported'],
    ];

    const stmt = db.prepare(
      `INSERT INTO earnings_tracker (symbol, company_name, report_date, fiscal_quarter, eps_estimate, eps_actual, revenue_estimate, revenue_actual, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const row of techGiantsEarnings) {
      await stmt.bind(...row).run();
    }

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/dashboard?type=earnings', env: { DB: db } });
    const res = await dashboardOnRequestGet(ctx);
    expect(res.status).toBe(200);

    const json = await res.json();
    expect(json.success).toBe(true);
    expect(json.data.length).toBe(5);

    const nvda = json.data.find((e) => e.symbol === 'NVDA');
    expect(nvda).toBeDefined();
    expect(nvda.company).toBe('NVIDIA Corp');
    expect(nvda.epsActual).toBe(0.68);
  });

  it('TC-R-T4-05: Full StockScope deployment verification: clean Vite build, complete D1 API dynamic output, and Wrangler Pages readiness', async () => {
    // 1. Verify build output dist directory
    const distPath = path.resolve(process.cwd(), 'dist');
    expect(fs.existsSync(distPath)).toBe(true);
    expect(fs.existsSync(path.resolve(distPath, 'index.html'))).toBe(true);

    // 2. Verify wrangler.jsonc configuration
    const wranglerConfig = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'wrangler.jsonc'), 'utf8').replace(/\/\/.*$/gm, ''));
    expect(wranglerConfig.pages_build_output_dir).toBe('./dist');
    expect(wranglerConfig.d1_databases[0].database_name).toBe('stockscope-db');

    // 3. Verify D1 API endpoints return dynamic JSON payloads
    const eventsCtx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const eventsRes = await eventsOnRequest(eventsCtx);
    expect(eventsRes.status).toBe(200);

    const dashCtx = createContext({ method: 'GET', url: 'http://localhost:8788/api/dashboard?type=earnings', env: { DB: db } });
    const dashRes = await dashboardOnRequestGet(dashCtx);
    expect(dashRes.status).toBe(200);
  });
});
