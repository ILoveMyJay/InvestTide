import {
  isPromotedEvent,
  isCalendarEvent,
  transformToEventItem,
  transformToCalendarItem,
  writePromotedEvents,
} from '../../cron-worker/src/promoter';
import type { ScoredNewsItem } from '../../cron-worker/src/types';

async function runDetailedStressTests() {
  console.log('====================================================');
  console.log('STRESS TEST & EDGE CASE SUITE: cron-worker/src/promoter.ts');
  console.log('====================================================\n');

  // 1. Case Sensitivity Matrix
  console.log('--- 1. English Keyword Case Sensitivity ---');
  const enKeywords = ['fomc', 'FOMC', 'Fomc', 'pce', 'PCE', 'cpi', 'CPI', 'ipo', 'IPO'];
  for (const word of enKeywords) {
    const item: ScoredNewsItem = {
      id: `kw-${word}`,
      title: `Market updates on ${word}`,
      content: '',
      source: 'cnbc',
      publishedAt: '2026-08-07T10:00:00Z',
      category: 'general',
      relevanceScore: 50,
      impact: 'neutral',
      keywords: [],
    };
    console.log(`Word: "${word}" | isPromoted: ${isPromotedEvent(item)} | isCalendar: ${isCalendarEvent(item)}`);
  }

  // 2. Chinese Fed Keyword Specificity
  console.log('\n--- 2. Chinese Fed Keyword Specificity ---');
  const fedTitles = [
    '美联储加息25个基点',
    '美联储降息预期升温',
    '美联储官员发表偏鹰派讲话',
    '美联储决议维持利率不变',
  ];
  for (const title of fedTitles) {
    const item: ScoredNewsItem = {
      id: `fed-${title}`,
      title,
      content: '',
      source: 'eastmoney',
      publishedAt: '2026-08-07T10:00:00Z',
      category: 'macro',
      relevanceScore: 50,
      impact: 'neutral',
      keywords: [],
    };
    console.log(`Title: "${title}" (score 50) | isPromoted: ${isPromotedEvent(item)} | isCalendar: ${isCalendarEvent(item)}`);
  }

  // 3. Stock Regex & Common Word Filtering
  console.log('\n--- 3. Stock Regex Matching ---');
  const stockTexts = [
    '600519.SH 贵州茅台发布财报',
    '600519.SS 贵州茅台发布财报',
    '000001.SZ 平安银行大涨',
    'NVDA 芯片暴涨',
    'nvda 芯片暴涨',
    'PCE 数据超预期，FED 加息',
  ];
  for (const text of stockTexts) {
    const item: ScoredNewsItem = {
      id: 'stock-test',
      title: text,
      content: '',
      source: 'eastmoney',
      publishedAt: '2026-08-07T10:00:00Z',
      category: 'tech',
      relevanceScore: 85,
      impact: 'positive',
      keywords: [],
    };
    const evt = transformToEventItem(item);
    console.log(`Text: "${text}" => Extracted Stocks: ${JSON.stringify(evt.relatedStocks)}`);
  }

  // 4. Date Parsing & Timezone Handling
  console.log('\n--- 4. Date Parsing Edge Cases ---');
  const dates = [
    '2026-08-07T00:00:00Z',
    '2026-08-07T12:30:45+08:00',
    'invalid-date-string',
    '',
  ];
  for (const d of dates) {
    const item: ScoredNewsItem = {
      id: 'date-test',
      title: '测试日期解析',
      content: '',
      source: 'eastmoney',
      publishedAt: d,
      category: 'general',
      relevanceScore: 85,
      impact: 'neutral',
      keywords: [],
    };
    const evt = transformToEventItem(item);
    const cal = transformToCalendarItem(item);
    console.log(`Input Date: "${d}" => Event Date: "${evt.date}", Time: "${evt.time}" | Cal Time: "${cal.time}"`);
  }

  // 5. Category Priority & Fallback
  console.log('\n--- 5. Category Inference Priority ---');
  const categoryTestItems: { title: string; category: ScoredNewsItem['category']; expected: string }[] = [
    { title: '美联储宣布降息，同时出台产业监管政策', category: 'macro', expected: 'policy vs fomc' },
    { title: '科技巨头重组 AI 算力部门', category: 'tech', expected: 'ma vs capex' },
    { title: '公司增持股份并拓展海外业务', category: 'general', expected: 'liquidity' },
  ];
  for (const { title, category } of categoryTestItems) {
    const item: ScoredNewsItem = {
      id: 'cat-test',
      title,
      content: '',
      source: 'eastmoney',
      publishedAt: '2026-08-07T10:00:00Z',
      category,
      relevanceScore: 85,
      impact: 'positive',
      keywords: [],
    };
    const evt = transformToEventItem(item);
    console.log(`Title: "${title}" (cat: ${category}) => Inferred Category: "${evt.category}"`);
  }

  // 6. DB Batching Chunk Size Test
  console.log('\n--- 6. DB Chunk Size & Batching Stress Test ---');
  const executedBatches: number[] = [];
  const mockDbStress: any = {
    prepare(sql: string) {
      return {
        bind(...args: any[]) {
          return { sql, args };
        },
      };
    },
    async batch(stmts: any[]) {
      executedBatches.push(stmts.length);
    },
  };

  // Generate 60 promoted items (which produces 60 UPDATEs + 60 INSERT events + 60 INSERT calendar = 180 statements)
  const manyItems: ScoredNewsItem[] = Array.from({ length: 60 }).map((_, i) => ({
    id: `stress-${i}`,
    title: `美联储决议第${i}条重大新闻`,
    content: 'FOMC降息',
    source: 'wallstreetcn',
    publishedAt: '2026-08-07T10:00:00Z',
    category: 'macro',
    relevanceScore: 95,
    impact: 'positive',
    keywords: ['FOMC'],
  }));

  const stressRes = await writePromotedEvents(mockDbStress, manyItems);
  console.log(`Stress result: ${JSON.stringify(stressRes)} | Batches executed statement counts: ${JSON.stringify(executedBatches)}`);
}

runDetailedStressTests().catch(console.error);
