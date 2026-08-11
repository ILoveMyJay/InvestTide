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

// Test Runner
async function runTests() {
  console.log('========================================');
  console.log('EMPIRICAL TEST SUITE: cron-worker/src/promoter.ts');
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
  // TEST 1: Empty input handling for writePromotedEvents
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    const result1 = await writePromotedEvents(db as any, []);
    assert(
      result1.eventsAdded === 0 && result1.calendarAdded === 0 && db.batchCalls.length === 0,
      'Test 1a: writePromotedEvents with empty array [] returns 0 added and makes 0 DB calls',
    );

    const result1b = await writePromotedEvents(null as any, []);
    assert(
      result1b.eventsAdded === 0 && result1b.calendarAdded === 0,
      'Test 1b: writePromotedEvents with null db returns 0 added without error',
    );

    const sampleNonPromoted: ScoredNewsItem = {
      id: 'news-1',
      title: '常规科技动态',
      content: '无重大事件',
      source: 'eastmoney',
      publishedAt: '2026-08-07T10:00:00Z',
      category: 'tech',
      relevanceScore: 50,
      impact: 'neutral',
      keywords: ['科技'],
    };
    const result1c = await writePromotedEvents(db as any, [sampleNonPromoted]);
    assert(
      result1c.eventsAdded === 0 && result1c.calendarAdded === 0 && db.batchCalls.length === 0,
      'Test 1c: writePromotedEvents with no matching items returns 0 added and 0 DB calls',
    );
  }

  // ----------------------------------------------------
  // TEST 2: Threshold & Keyword Rules for isPromotedEvent / isCalendarEvent
  // ----------------------------------------------------
  {
    const item79NoKw: ScoredNewsItem = {
      id: 'item-79',
      title: '普通行业新闻',
      source: 'cnbc',
      publishedAt: '2026-08-07T10:00:00Z',
      category: 'general',
      relevanceScore: 79,
      impact: 'neutral',
      keywords: [],
    };
    assert(isPromotedEvent(item79NoKw) === false, 'Test 2a: relevanceScore=79 without keywords is NOT promoted');

    const item80NoKw: ScoredNewsItem = {
      ...item79NoKw,
      relevanceScore: 80,
    };
    assert(isPromotedEvent(item80NoKw) === true, 'Test 2b: relevanceScore=80 without keywords IS promoted');

    const item79Kw: ScoredNewsItem = {
      ...item79NoKw,
      title: '某科技龙头拟推进重大产业政策支持及并购意向',
    };
    assert(isPromotedEvent(item79Kw) === true, 'Test 2c: relevanceScore=79 with keyword "并购/政策" IS promoted');

    const itemCal: ScoredNewsItem = {
      ...item79NoKw,
      title: '美联储公布最新 FOMC 利率决议及 PCE 指标',
    };
    assert(isCalendarEvent(itemCal) === true, 'Test 2d: isCalendarEvent detects "FOMC/PCE/美联储" keywords');
  }

  // ----------------------------------------------------
  // TEST 3: Edge Cases in ScoredNewsItem (Missing content, sourceUrl, malformed publishedAt)
  // ----------------------------------------------------
  {
    const itemMissingFields: ScoredNewsItem = {
      id: 'item-missing',
      title: '美联储宣布最新重组与利率政策',
      // content is undefined
      source: 'wallstreetcn',
      // sourceUrl is undefined
      publishedAt: 'INVALID_DATE_STRING_123',
      category: 'macro',
      relevanceScore: 85,
      impact: 'positive',
      keywords: ['美联储', '政策'],
    };

    const evt = transformToEventItem(itemMissingFields);
    assert(evt.summary === itemMissingFields.title, 'Test 3a: transformToEventItem fallback summary to title when content is missing');
    assert(evt.sourceUrl === undefined, 'Test 3b: transformToEventItem preserves undefined sourceUrl');
    assert(evt.linkVerified === 0, 'Test 3c: transformToEventItem sets linkVerified=0 when sourceUrl is missing');
    assert(!isNaN(new Date(evt.date).getTime()), 'Test 3d: parseDateTime handles malformed date string gracefully');

    const itemWithUrl: ScoredNewsItem = {
      ...itemMissingFields,
      sourceUrl: 'https://example.com/news/1',
      content: '  详细报道内容  ',
    };
    const evt2 = transformToEventItem(itemWithUrl);
    assert(evt2.summary === '详细报道内容', 'Test 3e: transformToEventItem trims content for summary');
    assert(evt2.linkVerified === 1, 'Test 3f: transformToEventItem sets linkVerified=1 when sourceUrl present');
  }

  // ----------------------------------------------------
  // TEST 4: Parameter Binding Alignment & Placeholders
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    const item: ScoredNewsItem = {
      id: 'item-bind-test',
      title: '美联储利率决议公布',
      content: '美联储保持利率不变',
      source: 'wallstreetcn',
      sourceUrl: 'https://wallstreetcn.com/1',
      publishedAt: '2026-08-07T12:00:00Z',
      category: 'macro',
      relevanceScore: 90,
      impact: 'positive',
      keywords: ['美联储', 'FOMC'],
    };

    await writePromotedEvents(db as any, [item]);
    assert(db.batchCalls.length === 1, 'Test 4a: Single batch call generated for 1 promoted item');

    const batch = db.batchCalls[0];
    assert(batch.length === 3, 'Test 4b: 1 promoted + calendar item generates exactly 3 SQL statements (update, insert event, insert cal)');

    // Verify Statement 1: Update auto_events
    const stmtUpdate = batch[0];
    assert(
      stmtUpdate.sql.includes('UPDATE auto_events SET is_promoted = 1 WHERE id = ?'),
      'Test 4c: Update statement SQL is correct',
    );
    assert(stmtUpdate.params.length === 1 && stmtUpdate.params[0] === 'item-bind-test', 'Test 4d: Update statement params match (1 param)');

    // Verify Statement 2: Insert into events
    const stmtEvent = batch[1];
    const eventPlaceholderCount = (stmtEvent.sql.match(/\?/g) || []).length;
    assert(
      eventPlaceholderCount === 15 && stmtEvent.params.length === 15,
      `Test 4e: Insert events SQL placeholder count (${eventPlaceholderCount}) matches params length (${stmtEvent.params.length})`,
    );

    // Verify Statement 3: Insert into calendar_events
    const stmtCal = batch[2];
    const calPlaceholderCount = (stmtCal.sql.match(/\?/g) || []).length;
    assert(
      calPlaceholderCount === 8 && stmtCal.params.length === 8,
      `Test 4f: Insert calendar_events SQL placeholder count (${calPlaceholderCount}) matches params length (${stmtCal.params.length})`,
    );
  }

  // ----------------------------------------------------
  // TEST 5: Large News Array (>50 items) D1 Batch Chunking Test
  // ----------------------------------------------------
  {
    const db = new MockD1Database();
    const largeList: ScoredNewsItem[] = [];

    // Create 60 items, all promoted and all calendar events
    for (let i = 0; i < 60; i++) {
      largeList.push({
        id: `news-large-${i}`,
        title: `美联储重组政策与并购大事件 ${i}`,
        content: `重大内容 ${i}`,
        source: 'eastmoney',
        publishedAt: '2026-08-07T12:00:00Z',
        category: 'macro',
        relevanceScore: 85,
        impact: 'positive',
        keywords: ['美联储', '并购'],
      });
    }

    const res = await writePromotedEvents(db as any, largeList);
    assert(res.eventsAdded === 60, 'Test 5a: eventsAdded is 60');
    assert(res.calendarAdded === 60, 'Test 5b: calendarAdded is 60');

    // Total statements: 60 updates + 60 event inserts + 60 cal inserts = 180 statements.
    // CHUNK_SIZE = 50.
    // Chunk 1: 50 stmts
    // Chunk 2: 50 stmts
    // Chunk 3: 50 stmts
    // Chunk 4: 30 stmts
    // Total batch calls = 4.
    assert(
      db.batchCalls.length === 4,
      `Test 5c: 180 statements chunked into 4 batch calls (actual: ${db.batchCalls.length})`,
    );
    assert(db.batchCalls[0].length === 50, 'Test 5d: Batch chunk 1 size is 50');
    assert(db.batchCalls[1].length === 50, 'Test 5e: Batch chunk 2 size is 50');
    assert(db.batchCalls[2].length === 50, 'Test 5f: Batch chunk 3 size is 50');
    assert(db.batchCalls[3].length === 30, 'Test 5g: Batch chunk 4 size is 30');
  }

  console.log('\n========================================');
  console.log(`SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log('========================================');

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch((err) => {
  console.error('Test run error:', err);
  process.exit(1);
});
