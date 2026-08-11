import {
  isPromotedEvent,
  isCalendarEvent,
  transformToEventItem,
  transformToCalendarItem,
  writePromotedEvents,
  EventItemRecord,
  CalendarItemRecord,
} from '../../cron-worker/src/promoter';
import type { ScoredNewsItem } from '../../cron-worker/src/types';

let totalTests = 0;
let passedTests = 0;
let failedTests = 0;
const failures: string[] = [];

function assert(condition: boolean, testName: string, detail?: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`[PASS] ${testName}`);
  } else {
    failedTests++;
    const msg = `[FAIL] ${testName}${detail ? `: ${detail}` : ''}`;
    console.error(msg);
    failures.push(msg);
  }
}

async function runTests() {
  console.log('====================================================');
  console.log('EMPIRICAL SUITE: cron-worker/src/promoter.ts');
  console.log('====================================================\n');

  // ----------------------------------------------------
  // Test Suite 1: isPromotedEvent Thresholds & Keywords
  // ----------------------------------------------------
  console.log('--- Suite 1: isPromotedEvent ---');

  const baseItem: ScoredNewsItem = {
    id: 'test-1',
    title: '普通行业新闻报道',
    content: '公司发布常规季度业绩与业务进展说明。',
    source: 'eastmoney',
    publishedAt: '2026-08-07T10:00:00Z',
    category: 'general',
    relevanceScore: 50,
    impact: 'neutral',
    keywords: ['常规'],
  };

  assert(
    isPromotedEvent({ ...baseItem, relevanceScore: 80 }) === true,
    'Promotes when relevanceScore == 80',
  );
  assert(
    isPromotedEvent({ ...baseItem, relevanceScore: 85 }) === true,
    'Promotes when relevanceScore > 80',
  );
  assert(
    isPromotedEvent({ ...baseItem, relevanceScore: 79 }) === false,
    'Does NOT promote when relevanceScore == 79 and no keyword',
  );

  // Testing keywords in title
  const promoterKeywords = [
    { text: '公司拟实施重大并购计划', kw: '并购' },
    { text: '筹划资产重组停牌公告', kw: '重组' },
    { text: '监管部门出台新政策', kw: '政策' },
    { text: '美联储决议将在今晚公布', kw: '美联储决议' },
    { text: 'FOMC会议最新声明发布', kw: 'FOMC' },
    { text: '央行公布最新利率决议', kw: '利率决议' },
  ];

  for (const { text, kw } of promoterKeywords) {
    assert(
      isPromotedEvent({ ...baseItem, relevanceScore: 50, title: text, content: '' }) === true,
      `Promotes low-score item with keyword in title: "${kw}"`,
    );
  }

  // Content matching
  assert(
    isPromotedEvent({
      ...baseItem,
      relevanceScore: 50,
      title: '行业动态观察',
      content: '今日出台了相关产业管理政策',
    }) === true,
    'Promotes low-score item when keyword is in content',
  );

  // Edge Case: Case sensitivity check for FOMC / fomc
  const isFomcLowercasePromoted = isPromotedEvent({
    ...baseItem,
    relevanceScore: 50,
    title: 'fomc rate decision expected today',
    content: '',
  });
  console.log(`[INFO] Lowercase 'fomc' promoted? ${isFomcLowercasePromoted}`);

  // Edge Case: Content undefined
  assert(
    isPromotedEvent({
      ...baseItem,
      relevanceScore: 50,
      title: '普通新闻',
      content: undefined,
    }) === false,
    'Handles undefined content safely without throw',
  );

  // Edge Case: "美联储" without "决议"
  const isFedOnlyPromoted = isPromotedEvent({
    ...baseItem,
    relevanceScore: 50,
    title: '美联储官员发表讲话',
    content: '',
  });
  console.log(`[INFO] '美联储' (without 决议) promoted at score 50? ${isFedOnlyPromoted}`);


  // ----------------------------------------------------
  // Test Suite 2: isCalendarEvent
  // ----------------------------------------------------
  console.log('\n--- Suite 2: isCalendarEvent ---');

  const calKeywords = ['美联储', 'FOMC', '议息', 'PCE', 'CPI', '非农', '财报', 'IPO', '申购', '决议'];
  for (const kw of calKeywords) {
    assert(
      isCalendarEvent({ ...baseItem, title: `重大数据: ${kw}`, content: '' }) === true,
      `Calendar keyword matched: "${kw}"`,
    );
  }

  assert(
    isCalendarEvent({ ...baseItem, title: '苹果公司新品发布会', content: '' }) === false,
    'Non-calendar item returns false for isCalendarEvent',
  );

  // Case sensitivity test
  assert(
    isCalendarEvent({ ...baseItem, title: 'US PCE inflation data', content: '' }) === true,
    'PCE uppercase matches calendar event',
  );
  const isPceLowercaseMatched = isCalendarEvent({ ...baseItem, title: 'us pce inflation data', content: '' });
  console.log(`[INFO] Lowercase 'pce' matched calendar event? ${isPceLowercaseMatched}`);


  // ----------------------------------------------------
  // Test Suite 3: transformToEventItem
  // ----------------------------------------------------
  console.log('\n--- Suite 3: transformToEventItem ---');

  const sampleItem: ScoredNewsItem = {
    id: 'news-999',
    title: '英伟达(NVDA)发布全新 Blackwell AI 芯片，CapEx 大增',
    content: '  微软与谷歌跟投算力基础设施建设，提升服务器算力规模。  ',
    source: 'wallstreetcn',
    sourceUrl: 'https://wallstreetcn.com/articles/12345',
    publishedAt: '2026-08-07T08:30:00Z',
    category: 'tech',
    relevanceScore: 92,
    impact: 'positive',
    keywords: ['AI', 'CapEx'],
  };

  const evtRecord = transformToEventItem(sampleItem);

  assert(evtRecord.id === 'evt-auto-news-999', 'ID prepended with evt-auto-');
  assert(evtRecord.title === sampleItem.title, 'Title preserved');
  assert(evtRecord.date.length === 10, `Date formatted YYYY-MM-DD: got ${evtRecord.date}`);
  assert(evtRecord.time.includes(evtRecord.date), `Time contains date: got ${evtRecord.time}`);
  assert(evtRecord.score === 5, `Score score=5 for relevanceScore 92: got ${evtRecord.score}`);
  assert(
    evtRecord.summary === '微软与谷歌跟投算力基础设施建设，提升服务器算力规模。',
    'Summary trimmed from content',
  );
  assert(evtRecord.category === 'capex', `Category inferred correctly as capex: got ${evtRecord.category}`);
  assert(evtRecord.source === '华尔街见闻', `Source name mapped to 华尔街见闻: got ${evtRecord.source}`);
  assert(evtRecord.sourceLevel === 'L1', `sourceLevel for wallstreetcn is L1: got ${evtRecord.sourceLevel}`);
  assert(evtRecord.linkVerified === 1, 'linkVerified === 1 when sourceUrl exists');
  assert(evtRecord.sourceUrl === 'https://wallstreetcn.com/articles/12345', 'sourceUrl preserved');
  assert(Array.isArray(evtRecord.relatedStocks), 'relatedStocks is an array');
  assert(evtRecord.relatedStocks.includes('NVDA'), `relatedStocks contains NVDA: ${JSON.stringify(evtRecord.relatedStocks)}`);
  assert(Array.isArray(evtRecord.benefitedSectors), 'benefitedSectors is an array');
  assert(evtRecord.benefitedSectors.length > 0, `benefitedSectors non-empty: ${JSON.stringify(evtRecord.benefitedSectors)}`);

  // Score mapping test
  assert(transformToEventItem({ ...sampleItem, relevanceScore: 89 }).score === 4, 'Score 89 maps to 4');
  assert(transformToEventItem({ ...sampleItem, relevanceScore: 80 }).score === 4, 'Score 80 maps to 4');
  assert(transformToEventItem({ ...sampleItem, relevanceScore: 75 }).score === 3, 'Score 75 maps to 3');

  // Summary fallback test
  const noContentEvt = transformToEventItem({ ...sampleItem, content: '   ' });
  assert(noContentEvt.summary === sampleItem.title, 'Summary falls back to title if content is whitespace');

  // Source mapping tests
  assert(transformToEventItem({ ...sampleItem, source: 'eastmoney', title: '消息' }).source === '东方财富', 'eastmoney -> 东方财富');
  assert(transformToEventItem({ ...sampleItem, source: 'cnbc', title: 'News' }).source === 'CNBC', 'cnbc -> CNBC');
  assert(transformToEventItem({ ...sampleItem, source: 'marketwatch', title: 'News' }).source === 'MarketWatch', 'marketwatch -> MarketWatch');
  assert(transformToEventItem({ ...sampleItem, source: 'custom_source', title: 'News' }).source === 'custom_source', 'custom_source preserved');

  // Stock regex filtering test: PCE/CPI common words should NOT be in stocks
  const macroEvt = transformToEventItem({
    ...sampleItem,
    title: '美联储发布 PCE 指标与 CPI 数据，关注 QQQ 走势',
    content: '',
  });
  assert(!macroEvt.relatedStocks.includes('PCE'), 'PCE excluded from relatedStocks');
  assert(!macroEvt.relatedStocks.includes('CPI'), 'CPI excluded from relatedStocks');
  assert(macroEvt.relatedStocks.includes('QQQ'), 'QQQ included in relatedStocks');


  // ----------------------------------------------------
  // Test Suite 4: transformToCalendarItem
  // ----------------------------------------------------
  console.log('\n--- Suite 4: transformToCalendarItem ---');

  const calRecord = transformToCalendarItem(sampleItem);
  assert(calRecord.id === 'cal-auto-news-999', 'Calendar ID prepended with cal-auto-');
  assert(calRecord.date === evtRecord.date, 'Calendar date matches event date');
  assert(calRecord.event === sampleItem.title, 'Calendar event matches title');
  assert(calRecord.importance === 'high', 'Calendar importance is high');
  assert(typeof calRecord.country === 'string', `Country inferred: ${calRecord.country}`);

  // Test midnight time formatting
  const midnightItem: ScoredNewsItem = {
    ...sampleItem,
    publishedAt: '2026-08-07T00:00:00Z',
  };
  const midnightCal = transformToCalendarItem(midnightItem);
  console.log(`[INFO] Midnight time display: ${midnightCal.time}`);


  // ----------------------------------------------------
  // Test Suite 5: writePromotedEvents & DB Batching
  // ----------------------------------------------------
  console.log('\n--- Suite 5: writePromotedEvents Mock DB Execution ---');

  const executedStatements: { sql: string; bindings: any[] }[] = [];
  let batchCalls = 0;

  const mockDb: any = {
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return { sql, bindings: args };
        },
      };
    },
    async batch(statements: any[]) {
      batchCalls++;
      executedStatements.push(...statements);
      return [];
    },
  };

  const testItems: ScoredNewsItem[] = [
    {
      id: 'p1',
      title: '美联储决议宣布降息25个基点',
      content: 'FOMC投票通过降息决议',
      source: 'wallstreetcn',
      publishedAt: '2026-08-07T12:00:00Z',
      category: 'macro',
      relevanceScore: 95,
      impact: 'positive',
      keywords: ['FOMC'],
    },
    {
      id: 'p2',
      title: '常规行业周报',
      content: '本周无重大政策或并购事件',
      source: 'eastmoney',
      publishedAt: '2026-08-07T12:00:00Z',
      category: 'general',
      relevanceScore: 60,
      impact: 'neutral',
      keywords: [],
    },
    {
      id: 'p3',
      title: 'A公司宣布重大重组公告',
      content: '拟收购B公司100%股权',
      source: 'eastmoney',
      publishedAt: '2026-08-07T12:00:00Z',
      category: 'ma',
      relevanceScore: 70, // low score but has keyword '重组'
      impact: 'positive',
      keywords: ['重组'],
    },
  ];

  const result = await writePromotedEvents(mockDb, testItems);

  assert(result.eventsAdded === 2, `eventsAdded should be 2 (p1 & p3 promoted): got ${result.eventsAdded}`);
  assert(result.calendarAdded === 1, `calendarAdded should be 1 (p1 matches calendar keywords): got ${result.calendarAdded}`);
  assert(batchCalls > 0, 'db.batch was called');

  // Verify statements inside batch
  const autoUpdates = executedStatements.filter((s) => s.sql.includes('UPDATE auto_events'));
  const eventInserts = executedStatements.filter((s) => s.sql.includes('INSERT OR IGNORE INTO events'));
  const calInserts = executedStatements.filter((s) => s.sql.includes('INSERT OR IGNORE INTO calendar_events'));

  assert(autoUpdates.length === 2, `2 UPDATE auto_events statements: got ${autoUpdates.length}`);
  assert(eventInserts.length === 2, `2 INSERT INTO events statements: got ${eventInserts.length}`);
  assert(calInserts.length === 1, `1 INSERT INTO calendar_events statement: got ${calInserts.length}`);

  // Check JSON stringification for array fields
  if (eventInserts.length > 0) {
    const bindArgs = eventInserts[0].bindings;
    // Schema fields: id(0), title(1), time(2), date(3), category(4), impact(5), score(6), summary(7), transmission_logic(8), related_stocks(9), source(10), source_level(11), source_url(12), link_verified(13), benefited_sectors(14)
    const relatedStocksArg = bindArgs[9];
    const benefitedSectorsArg = bindArgs[14];

    assert(
      typeof relatedStocksArg === 'string' && relatedStocksArg.startsWith('['),
      `related_stocks is JSON stringified array: got ${relatedStocksArg}`,
    );
    assert(
      typeof benefitedSectorsArg === 'string' && benefitedSectorsArg.startsWith('['),
      `benefited_sectors is JSON stringified array: got ${benefitedSectorsArg}`,
    );
  }

  // ----------------------------------------------------
  // Summary
  // ----------------------------------------------------
  console.log('\n====================================================');
  console.log(`TEST RESULTS SUMMARY:`);
  console.log(`Total: ${totalTests} | Passed: ${passedTests} | Failed: ${failedTests}`);
  console.log('====================================================');

  if (failedTests > 0) {
    console.error('\nFailures:');
    failures.forEach((f) => console.error(f));
  }
}

runTests().catch((err) => {
  console.error('Unhandled error in test runner:', err);
  process.exit(1);
});
