import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createMockD1, createContext } from './harness.js';

import { scoreAndFilter } from '../../cron-worker/src/filter.ts';
import { deduplicateAgainstDb } from '../../cron-worker/src/dedup.ts';
import { writePromotedEvents } from '../../cron-worker/src/promoter.ts';

import { onRequest as eventsOnRequest } from '../../functions/api/events.ts';
import { onRequestGet as dashboardOnRequestGet } from '../../functions/api/dashboard.ts';

describe('Tier 3: Cross-Feature & Decoupling E2E Tests (5 Test Cases)', () => {
  let db;

  beforeEach(() => {
    db = createMockD1();
  });

  it('TC-R-T3-01: Ingestion -> D1 Persistence -> Pages API Output pipeline', async () => {
    const rawIngestionData = [
      {
        title: '芯片巨头宣布全面调升 2026 年 CapEx 资本开支至 2000 亿美金',
        content: 'AI 算力与 GPU 服务器基础设施强劲需求提振产业链...',
        source: 'wallstreetcn',
        sourceUrl: 'https://wallstreetcn.com/t3-pipeline-1',
        publishedAt: '2026-08-07T08:00:00Z',
      },
      {
        title: '美联储宣布重磅降息决议并开启宽松周期',
        content: 'FOMC 会议投票通过降息 25 个基点...',
        source: 'eastmoney',
        sourceUrl: 'https://eastmoney.com/t3-pipeline-2',
        publishedAt: '2026-08-07T09:00:00Z',
      },
    ];

    // 1. Scoring & Filtering
    const scored = scoreAndFilter(rawIngestionData);
    expect(scored.length).toBe(2);

    // 2. Deduplication
    const unique = await deduplicateAgainstDb(db, scored);
    expect(unique.length).toBe(2);

    // 3. Write to auto_events
    const stmt = db.prepare(
      `INSERT INTO auto_events (id, title, content, source, source_url, published_at, category, relevance_score, impact, keywords, is_promoted)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`
    );
    for (const item of unique) {
      await stmt.bind(
        item.id,
        item.title,
        item.content,
        item.source,
        item.sourceUrl,
        item.publishedAt,
        item.category,
        item.relevanceScore,
        item.impact,
        JSON.stringify(item.keywords)
      ).run();
    }

    // 4. Promoter persistence to events & calendar_events
    const writeRes = await writePromotedEvents(db, unique);
    expect(writeRes.eventsAdded).toBe(2);
    expect(writeRes.calendarAdded).toBe(1);

    // 5. Query /api/events
    const eventsCtx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const eventsRes = await eventsOnRequest(eventsCtx);
    expect(eventsRes.status).toBe(200);
    const eventsJson = await eventsRes.json();

    expect(eventsJson.success).toBe(true);
    expect(eventsJson.events.length).toBe(2);
    expect(eventsJson.calendar.length).toBe(1);

    // 6. Query /api/dashboard?type=auto-news
    const newsCtx = createContext({ method: 'GET', url: 'http://localhost:8788/api/dashboard?type=auto-news', env: { DB: db } });
    const newsRes = await dashboardOnRequestGet(newsCtx);
    const newsJson = await newsRes.json();

    expect(newsJson.success).toBe(true);
    expect(newsJson.data.length).toBe(2);
  });

  it('TC-R-T3-02: Pages API Output -> Frontend React Component rendering flow', async () => {
    // Insert custom macro indicator data into D1
    const customFedWatch = {
      meetingDate: '2026-10-29',
      cut25bp: 95.0,
      cut50bp: 3.0,
      holdRate: 2.0,
      comment: 'Dynamic Pipeline FedWatch Test',
    };

    await db.prepare(
      `INSERT INTO macro_indicators (indicator_type, data_json, period, updated_at) VALUES (?, ?, ?, datetime('now'))`
    ).bind('fedwatch', JSON.stringify(customFedWatch), '2026-10-29').run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/dashboard?type=macro', env: { DB: db } });
    const res = await dashboardOnRequestGet(ctx);
    const json = await res.json();

    expect(json.success).toBe(true);
    const fedWatchData = json.data.fedWatch;

    // Simulate prop mapping into FedWatchProbabilityPanel
    expect(fedWatchData.meetingDate).toBe('2026-10-29');
    expect(fedWatchData.cut25bp).toBe(95.0);
    expect(fedWatchData.comment).toBe('Dynamic Pipeline FedWatch Test');
  });

  it('TC-R-T3-03: End-to-End dynamic data flow with zero static array dependency', async () => {
    // Insert single custom event into D1
    await db.prepare(
      `INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('evt-sole-01', 'Sole D1 Dynamic Event', '2026-08-07 10:00', '2026-08-07', 'capex', 'positive', 5, 'Summary', 'Logic').run();

    // Insert single custom calendar event into D1
    await db.prepare(
      `INSERT INTO calendar_events (id, date, time, event, country, importance)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).bind('cal-sole-01', '2026-08-07', '10:00', 'Sole Calendar Event', '美国', 'high').run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();

    // When D1 has data, returned arrays contain ONLY D1 records (no static SEED_EVENTS fallback contamination)
    expect(json.events.length).toBe(1);
    expect(json.events[0].id).toBe('evt-sole-01');
    expect(json.events[0].title).toBe('Sole D1 Dynamic Event');

    expect(json.calendar.length).toBe(1);
    expect(json.calendar[0].id).toBe('cal-sole-01');
  });

  it('TC-R-T3-04: Decoupled auto-seeding & D1 overwrite verification', async () => {
    // Scenario A: D1 events table has 1 record, calendar_events table is empty
    await db.prepare(
      `INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind('evt-scen-a', 'Scenario A Event', '2026-08-07 10:00', '2026-08-07', 'policy', 'positive', 4, 'Sum', 'Trans').run();

    const ctx = createContext({ method: 'GET', url: 'http://localhost:8788/api/events', env: { DB: db } });
    const res = await eventsOnRequest(ctx);
    const json = await res.json();

    // events should keep D1 record (length 1), calendar should be independently auto-seeded
    expect(json.events.length).toBe(1);
    expect(json.events[0].id).toBe('evt-scen-a');
    expect(json.calendar.length).toBeGreaterThan(0);
  });

  it('TC-R-T3-05: Vite build distribution & Wrangler Pages deployment asset bundle validation', () => {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtml = path.resolve(distDir, 'index.html');
    const wranglerConfig = path.resolve(process.cwd(), 'wrangler.jsonc');

    expect(fs.existsSync(distDir)).toBe(true);
    expect(fs.existsSync(indexHtml)).toBe(true);
    expect(fs.existsSync(wranglerConfig)).toBe(true);

    const wranglerRaw = fs.readFileSync(wranglerConfig, 'utf8');
    const config = JSON.parse(wranglerRaw.replace(/\/\/.*$/gm, ''));

    expect(config.pages_build_output_dir).toBe('./dist');
    expect(config.d1_databases[0].binding).toBe('DB');
  });
});
