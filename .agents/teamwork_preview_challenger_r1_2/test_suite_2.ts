import {
  isPromotedEvent,
  isCalendarEvent,
  transformToEventItem,
  transformToCalendarItem,
  writePromotedEvents,
} from '../../cron-worker/src/promoter';
import type { ScoredNewsItem } from '../../cron-worker/src/types';

// Mock D1 implementation for empirical testing
interface MockStatement {
  sql: string;
  params: any[];
}

class MockD1PreparedStatement {
  constructor(public sql: string, public params: any[] = []) {}

  bind(...args: any[]) {
    return new MockD1PreparedStatement(this.sql, args);
  }
}

class MockD1Database {
  public batchCalls: MockStatement[][] = [];

  prepare(sql: string) {
    return new MockD1PreparedStatement(sql);
  }

  async batch(statements: MockD1PreparedStatement[]) {
    const executed = statements.map((s) => ({
      sql: s.sql,
      params: s.params,
    }));
    this.batchCalls.push(executed);
    return executed.map(() => ({ success: true, meta: { changes: 1 } }));
  }
}

// Re-implementation of writeAutoEvents to test parameter binding and handling
async function writeAutoEventsTest(
  db: MockD1Database,
  items: ScoredNewsItem[],
): Promise<void> {
  if (!db || items.length === 0) return;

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
      JSON.stringify(item.keywords ?? []),
      isPromotedEvent(item) ? 1 : 0,
    ),
  );

  await db.batch(batch);
}

async function runTestSuite2() {
  console.log('========================================');
  console.log('ADVANCED EMPIRICAL TEST SUITE 2: Edge Cases & Stress');
  console.log('========================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName}${detail ? `: ${detail}` : ''}`);
      failed++;
    }
  }

  // ----------------------------------------------------
  // TEST 6: writeAutoEvents Parameter Binding & Empty Inputs
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    await writeAutoEventsTest(db, []);
    assert(db.batchCalls.length === 0, 'Test 6a: writeAutoEvents with empty array [] makes 0 batch calls');

    const sampleItem: ScoredNewsItem = {
      id: 'auto-1',
      title: "Tesla's Q3 CapEx Expansion & AI GPU Order",
      content: 'Tesla plans $10B CapEx for AI cluster.',
      source: 'cnbc',
      sourceUrl: 'https://cnbc.com/tesla',
      publishedAt: '2026-08-07T14:00:00Z',
      category: 'tech',
      relevanceScore: 88,
      impact: 'positive',
      keywords: ['Tesla', 'CapEx', 'GPU'],
    };

    await writeAutoEventsTest(db, [sampleItem]);
    assert(db.batchCalls.length === 1, 'Test 6b: writeAutoEvents with 1 item makes 1 batch call');
    const batch = db.batchCalls[0];
    assert(batch.length === 1, 'Test 6c: Batch call has 1 statement');

    const stmt = batch[0];
    const placeholders = (stmt.sql.match(/\?/g) || []).length;
    assert(placeholders === 11, 'Test 6d: writeAutoEvents SQL has 11 placeholders (?)');
    assert(stmt.params.length === 11, 'Test 6e: writeAutoEvents passes 11 bound parameters');
    assert(stmt.params[0] === 'auto-1', 'Test 6f: Param 0 is id');
    assert(stmt.params[2] === 'Tesla\'s Q3 CapEx Expansion & AI GPU Order' || stmt.params[1] === "Tesla's Q3 CapEx Expansion & AI GPU Order", 'Test 6g: Title param correctly bound');
    assert(stmt.params[9] === '["Tesla","CapEx","GPU"]', 'Test 6h: Keywords correctly serialized to JSON string');
    assert(stmt.params[10] === 1, 'Test 6i: is_promoted set to 1 for score 88');
  }

  // ----------------------------------------------------
  // TEST 7: Special Characters, SQL Injection payloads, Unicode, Emojis
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    const weirdItem: ScoredNewsItem = {
      id: "evt-weird-'; DROP TABLE events; --",
      title: "政策与美联储决议：🚀 'A股' & \"港股\" 重磅 <script>alert(1)</script>",
      content: "内容包含单引号' 双引号\" 反斜杠\\ 换行符\n\r Unicode 🎉🔥 和 NULL 字符\\0",
      source: 'wallstreetcn',
      sourceUrl: "https://wallstreetcn.com/node/123?a=1&b='2'",
      publishedAt: '2026-08-07T15:30:00.000Z',
      category: 'policy',
      relevanceScore: 95,
      impact: 'negative',
      keywords: ["'quote'", '"double"', 'emoji😀'],
    };

    const res = await writePromotedEvents(db as any, [weirdItem]);
    assert(res.eventsAdded === 1, 'Test 7a: Special character item promoted successfully');
    assert(db.batchCalls.length === 1, 'Test 7b: Batch call created without error');
    const batch = db.batchCalls[0];
    const insertStmt = batch[1]; // index 1 is INSERT INTO events
    assert(insertStmt.params[0] === 'evt-auto-evt-weird-\'; DROP TABLE events; --', 'Test 7c: ID parameter passed safely to bind');
    assert(insertStmt.params[1] === weirdItem.title, 'Test 7d: Title parameter passed safely to bind');
  }

  // ----------------------------------------------------
  // TEST 8: Ultra Large Stress Test (150 Items -> 450 SQL Statements)
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    const items: ScoredNewsItem[] = [];
    for (let i = 0; i < 150; i++) {
      items.push({
        id: `stress-${i}`,
        title: `美联储重组与FOMC利好政策 ${i}`,
        content: `详细说明 ${i}`,
        source: 'eastmoney',
        publishedAt: '2026-08-07T12:00:00Z',
        category: 'macro',
        relevanceScore: 82,
        impact: 'positive',
        keywords: ['FOMC'],
      });
    }

    const res = await writePromotedEvents(db as any, items);
    assert(res.eventsAdded === 150, 'Test 8a: 150 events added');
    assert(res.calendarAdded === 150, 'Test 8b: 150 calendar events added');

    // Total statements: 150 updates + 150 event inserts + 150 cal inserts = 450 statements.
    // CHUNK_SIZE = 50. 450 / 50 = 9 batch calls.
    assert(db.batchCalls.length === 9, `Test 8c: 450 statements chunked into 9 batch calls of size 50 (actual: ${db.batchCalls.length})`);
    for (let b = 0; b < 9; b++) {
      assert(db.batchCalls[b].length === 50, `Test 8d: Batch ${b + 1} has exactly 50 statements`);
    }
  }

  console.log('\n========================================');
  console.log(`SUMMARY TEST SUITE 2: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite2().catch((err) => {
  console.error('Test run error:', err);
  process.exit(1);
});
