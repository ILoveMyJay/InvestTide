// tests/verify_m1_api.js
// Standalone Node.js verification & stress testing script for Milestone 1 APIs
// (functions/api/news.ts and functions/api/social-sentiment.ts)

import { onRequestGet as newsOnRequestGet } from '../functions/api/news.ts';
import { onRequestGet as socialOnRequestGet } from '../functions/api/social-sentiment.ts';

const results = {
  passed: 0,
  failed: 0,
  warnings: 0,
  details: []
};

function logResult(suite, name, pass, detail = '', warning = false) {
  if (pass) {
    if (warning) {
      results.warnings++;
      console.log(`[WARN] [${suite}] ${name}: ${detail}`);
    } else {
      results.passed++;
      console.log(`[PASS] [${suite}] ${name} ${detail ? '- ' + detail : ''}`);
    }
  } else {
    results.failed++;
    console.error(`[FAIL] [${suite}] ${name}: ${detail}`);
  }
  results.details.push({ suite, name, pass, warning, detail });
}

// ── Re-implementation of internal algorithms for isolated empirical testing ──

// Bigram Jaccard Deduplication from news.ts
function getBigrams(text) {
  const norm = (text || '').toLowerCase().replace(/\s+/g, '');
  const set = new Set();
  if (norm.length < 2) return set;
  for (let i = 0; i < norm.length - 1; i++) set.add(norm.slice(i, i + 2));
  return set;
}

function deduplicateNews(items) {
  const result = [];
  const bigramList = [];

  for (const item of items) {
    const titleClean = (item.title || '').trim();
    if (!titleClean) {
      const isDupEmpty = result.some(existing => (!existing.title || !existing.title.trim()) && existing.content === item.content);
      if (!isDupEmpty) {
        result.push(item);
        bigramList.push(new Set());
      }
      continue;
    }

    const itemBigram = getBigrams(titleClean);
    let isDup = false;

    for (let k = 0; k < result.length; k++) {
      const existingTitle = (result[k].title || '').trim();
      if (existingTitle && existingTitle === titleClean) {
        isDup = true;
        break;
      }
      const existingBigrams = bigramList[k];
      if (existingBigrams.size === 0) continue;

      let intersection = 0;
      for (const b of itemBigram) if (existingBigrams.has(b)) intersection++;
      const union = itemBigram.size + existingBigrams.size - intersection;
      const jaccard = union === 0 ? 0 : intersection / union;
      if (jaccard > 0.6) { isDup = true; break; }
    }

    if (!isDup) {
      result.push(item);
      bigramList.push(itemBigram);
    }
  }
  return result;
}

// Keyword Rules & Sentiment from news.ts
const KEYWORD_RULES = [
  { pattern: /\bNVDA\b|英伟达|\bNVIDIA\b/i, score: 40, category: 'tech' },
  { pattern: /\bAMD\b|\bIntel\b|英特尔|\bMSFT\b|微软|\bGOOGL\b|谷歌|\bMETA\b|\bAMZN\b|亚马逊/i, score: 40, category: 'tech' },
  { pattern: /降息|加息|\bFOMC\b|美联储|\bFed\b|利率决议|央行/i, score: 35, category: 'macro' },
  { pattern: /财报|业绩|营收超预期|利润|\bEPS\b|\bearnings\b|\bbeat\b|\bmiss\b/i, score: 30, category: 'earnings' },
  { pattern: /\bAI\b|人工智能|\bGPU\b|算力|大模型|半导体|芯片|\bHBM\b/i, score: 25, category: 'tech' },
  { pattern: /\bCapEx\b|资本开支|数据中心|云计算/i, score: 20, category: 'tech' },
  { pattern: /并购|收购|重组|\bM&A\b|出口管制|制裁|关税/i, score: 20, category: 'ma' },
  { pattern: /\bPCE\b|\bCPI\b|通胀|就业|非农|\bGDP\b/i, score: 15, category: 'macro' },
  { pattern: /光模块|\bCPO\b|服务器|存储|\bDRAM\b|\bNAND\b|\bSSD\b/i, score: 15, category: 'tech' },
];

const POSITIVE_PATTERNS_NEWS = [/降息/, /超预期/, /\bbeat\b/i, /上涨/, /大涨/, /新高/, /突破/, /利好/, /增长/, /反弹/, /surging/i, /soaring/i];
const NEGATIVE_PATTERNS_NEWS = [/加息/, /\bmiss\b/i, /下跌/, /暴跌/, /重挫/, /崩盘/, /利空/, /下滑/, /衰退/, /制裁/, /管制/, /plunge/i, /slump/i];

function calculateScoreAndSentiment(title, content = '') {
  const text = `${title} ${content}`;
  let score = 0;
  let category = 'general';
  const matchedKeywords = [];

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      score += rule.score;
      const m = text.match(rule.pattern);
      if (m) matchedKeywords.push(m[0]);
      if (category === 'general') category = rule.category;
    }
  }

  let pos = 0, neg = 0;
  for (const p of POSITIVE_PATTERNS_NEWS) if (p.test(text)) pos++;
  for (const n of NEGATIVE_PATTERNS_NEWS) if (n.test(text)) neg++;
  const impact = pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral';

  return {
    relevanceScore: Math.min(100, score || 20),
    category,
    impact,
    keywords: [...new Set(matchedKeywords)]
  };
}

// Sentiment Analysis from social-sentiment.ts
const BULLISH_WORDS_SOCIAL = [/\bbullish\b/i, /\bcall\b/i, /\bmoon\b/i, /\bbuy\b/i, /\blong\b/i, /\bsurging\b/i, /\bbeat\b/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/, /利好/];
const BEARISH_WORDS_SOCIAL = [/\bbearish\b/i, /\bput\b/i, /\bcrash\b/i, /\bsell\b/i, /\bshort\b/i, /\bdump\b/i, /\bmiss\b/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/, /利空/];

function analyzePostSentiment(text) {
  let bullHits = 0, bearHits = 0;
  for (const w of BULLISH_WORDS_SOCIAL) if (w.test(text)) bullHits++;
  for (const w of BEARISH_WORDS_SOCIAL) if (w.test(text)) bearHits++;

  let sentiment = 'neutral';
  let sentimentScore = 50;

  if (bullHits > bearHits) {
    sentiment = 'bullish';
    sentimentScore = Math.min(98, 60 + (bullHits - bearHits) * 8);
  } else if (bearHits > bullHits) {
    sentiment = 'bearish';
    sentimentScore = Math.max(5, 40 - (bearHits - bullHits) * 8);
  }
  return { sentiment, sentimentScore, bullHits, bearHits };
}


// ── TEST RUNNER ──
async function runTests() {
  console.log('=====================================================');
  console.log('   MILESTONE 1 API VERIFICATION & STRESS TEST SUITE  ');
  console.log('=====================================================\n');

  // ---------------------------------------------------------
  // SUITE 1: news.ts Handler Verification
  // ---------------------------------------------------------
  console.log('--- SUITE 1: functions/api/news.ts Handlers ---');

  // Test 1.1: Zero-Config Fallback Execution
  try {
    const req = new Request('https://stockscope.local/api/news?q=NVDA&limit=10');
    const env = {}; // No API keys
    const start = Date.now();
    const res = await newsOnRequestGet({ request: req, env });
    const elapsed = Date.now() - start;

    if (res.status === 200) {
      const json = await res.json();
      const validSchema = json.success === true &&
        json.fallbackUsed === true &&
        typeof json.sourceStatus === 'object' &&
        Array.isArray(json.data);

      if (validSchema) {
        logResult('SUITE 1', 'Test 1.1 Zero-Config Fallback Response Schema', true, `Returned ${json.data.length} items in ${elapsed}ms. Active sources: [${json.activeSources.join(', ')}]`);

        // Verify unconfigured sources status
        const serpUnconf = json.sourceStatus.serpapi?.status === 'unconfigured';
        const tavilyUnconf = json.sourceStatus.tavily?.status === 'unconfigured';
        const bochaUnconf = json.sourceStatus.bocha?.status === 'unconfigured';
        logResult('SUITE 1', 'Test 1.1 Unconfigured API Keys Flagged', serpUnconf && tavilyUnconf && bochaUnconf, `serpapi:${json.sourceStatus.serpapi?.status}, tavily:${json.sourceStatus.tavily?.status}, bocha:${json.sourceStatus.bocha?.status}`);

        // Verify item structure
        if (json.data.length > 0) {
          const item = json.data[0];
          const hasFields = item.id && item.title && item.source && item.sourceType && item.publishedAt && typeof item.relevanceScore === 'number' && item.impact && item.category;
          logResult('SUITE 1', 'Test 1.1 NewsItem Field Integrity', !!hasFields, `Sample item id: ${item.id}, source: ${item.source}`);
        } else {
          logResult('SUITE 1', 'Test 1.1 NewsItem Field Integrity', false, 'Data array is empty (network endpoints failed or offline)');
        }
      } else {
        logResult('SUITE 1', 'Test 1.1 Zero-Config Fallback Response Schema', false, 'Invalid JSON schema structure');
      }
    } else {
      logResult('SUITE 1', 'Test 1.1 Zero-Config Fallback HTTP Status', false, `HTTP Status ${res.status}`);
    }
  } catch (err) {
    logResult('SUITE 1', 'Test 1.1 Zero-Config Fallback Execution', false, err.message);
  }

  // Test 1.2: API Key Routing (Key Detection)
  try {
    const req = new Request('https://stockscope.local/api/news?q=AI');
    const env = {
      SERPAPI_API_KEY: 'mock_serp_key',
      TAVILY_API_KEY: 'mock_tavily_key',
      BOCHA_API_KEY: 'mock_bocha_key'
    };
    const res = await newsOnRequestGet({ request: req, env });
    const json = await res.json();
    
    // Check that sourceStatus shows serpapi, tavily, bocha attempted (status 'error' or 'ok', not 'unconfigured')
    const serpAttempted = json.sourceStatus.serpapi?.status !== 'unconfigured';
    const tavilyAttempted = json.sourceStatus.tavily?.status !== 'unconfigured';
    const bochaAttempted = json.sourceStatus.bocha?.status !== 'unconfigured';

    logResult('SUITE 1', 'Test 1.2 API Key Routing & Invocation', serpAttempted && tavilyAttempted && bochaAttempted, `serpapi: ${json.sourceStatus.serpapi?.status}, tavily: ${json.sourceStatus.tavily?.status}, bocha: ${json.sourceStatus.bocha?.status}`);
  } catch (err) {
    logResult('SUITE 1', 'Test 1.2 API Key Routing', false, err.message);
  }

  // Test 1.3: Category Filtering & Sorting
  try {
    const req = new Request('https://stockscope.local/api/news?q=NVDA&category=tech&limit=20');
    const env = {};
    const res = await newsOnRequestGet({ request: req, env });
    const json = await res.json();

    if (json.data && json.data.length > 0) {
      const allTech = json.data.every(item => item.category === 'tech');
      logResult('SUITE 1', 'Test 1.3 Category Filtering (category=tech)', allTech, `Items count: ${json.data.length}, all items category=tech: ${allTech}`);

      // Verify sorting descending by relevanceScore then publishedAt
      let sortedCorrectly = true;
      for (let i = 0; i < json.data.length - 1; i++) {
        const a = json.data[i];
        const b = json.data[i + 1];
        if (a.relevanceScore < b.relevanceScore) {
          sortedCorrectly = false;
          break;
        }
      }
      logResult('SUITE 1', 'Test 1.3 News Relevance Score Sorting', sortedCorrectly, `Sorted descending: ${sortedCorrectly}`);
    } else {
      logResult('SUITE 1', 'Test 1.3 Category Filtering', true, 'No items returned to test filtering (network fallback empty)', true);
    }
  } catch (err) {
    logResult('SUITE 1', 'Test 1.3 Category Filtering', false, err.message);
  }


  // ---------------------------------------------------------
  // SUITE 2: social-sentiment.ts Handler Verification
  // ---------------------------------------------------------
  console.log('\n--- SUITE 2: functions/api/social-sentiment.ts Handlers ---');

  // Test 2.1: Zero-Config Fallback Execution
  try {
    const req = new Request('https://stockscope.local/api/social-sentiment?symbol=NVDA&limit=10');
    const env = {};
    const start = Date.now();
    const res = await socialOnRequestGet({ request: req, env });
    const elapsed = Date.now() - start;

    if (res.status === 200) {
      const json = await res.json();
      const validSchema = json.success === true &&
        json.symbol === 'NVDA' &&
        json.market === 'us' &&
        typeof json.sentimentSummary === 'object' &&
        typeof json.sourcesBreakdown === 'object' &&
        Array.isArray(json.topDiscussions);

      if (validSchema) {
        logResult('SUITE 2', 'Test 2.1 Zero-Config Fallback Schema & Handler', true, `Executed in ${elapsed}ms, score: ${json.sentimentSummary.score}, rating: ${json.sentimentSummary.rating}`);

        const summary = json.sentimentSummary;
        const validSummary = typeof summary.score === 'number' &&
          ['Extremely Bullish', 'Bullish', 'Neutral', 'Bearish', 'Extremely Bearish'].includes(summary.rating) &&
          typeof summary.bullishRatio === 'number' &&
          typeof summary.bearishRatio === 'number' &&
          typeof summary.neutralRatio === 'number';

        logResult('SUITE 2', 'Test 2.1 Sentiment Summary Calculation', validSummary, `Score: ${summary.score}, Rating: ${summary.rating}, Bullish: ${summary.bullishRatio}, Bearish: ${summary.bearishRatio}`);
      } else {
        logResult('SUITE 2', 'Test 2.1 Zero-Config Fallback Schema', false, 'Invalid response structure');
      }
    } else {
      logResult('SUITE 2', 'Test 2.1 Zero-Config Fallback HTTP Status', false, `HTTP ${res.status}`);
    }
  } catch (err) {
    logResult('SUITE 2', 'Test 2.1 Zero-Config Fallback Execution', false, err.message);
  }

  // Test 2.2: A-Share Ticker Market Auto-Detection
  try {
    const req = new Request('https://stockscope.local/api/social-sentiment?symbol=600519');
    const env = {};
    const res = await socialOnRequestGet({ request: req, env });
    const json = await res.json();

    const isAShare = json.symbol === '600519' && json.market === 'a';
    logResult('SUITE 2', 'Test 2.2 A-Share Market Auto-Detection (600519 -> a)', isAShare, `symbol: ${json.symbol}, market: ${json.market}`);
  } catch (err) {
    logResult('SUITE 2', 'Test 2.2 A-Share Market Auto-Detection', false, err.message);
  }

  // Test 2.3: API Key Routing (X / SerpAPI Key Detection)
  try {
    const req = new Request('https://stockscope.local/api/social-sentiment?symbol=TSLA');
    const env = { X_BEARER_TOKEN: 'mock_token', SERPAPI_API_KEY: 'mock_key' };
    const res = await socialOnRequestGet({ request: req, env });
    const json = await res.json();

    logResult('SUITE 2', 'Test 2.3 API Key Parameter Handling', json.success === true, `Response success: ${json.success}`);
  } catch (err) {
    logResult('SUITE 2', 'Test 2.3 API Key Parameter Handling', false, err.message);
  }


  // ---------------------------------------------------------
  // SUITE 3: News Deduplication Algorithm Stress Testing
  // ---------------------------------------------------------
  console.log('\n--- SUITE 3: News Deduplication Algorithm Stress Harness ---');

  // Test 3.1: Identical and Near-Identical Titles
  const dupBatch1 = [
    { title: 'NVIDIA quarterly revenue surges by 200% year over year' },
    { title: 'NVIDIA quarterly revenue surges by 200% year over year!' },
    { title: 'nvidia quarterly revenue surges by 200% year over year' },
  ];
  const dedup1 = deduplicateNews(dupBatch1);
  logResult('SUITE 3', 'Test 3.1 Identical & Case/Punctuation Title Deduplication', dedup1.length === 1, `Input 3 titles -> Output ${dedup1.length} item(s)`);

  // Test 3.2: High Overlap Chinese Titles (Jaccard Threshold Assessment)
  const dupBatch2 = [
    { title: '英伟达美股盘前大涨5% 芯片板块集体反弹' },
    { title: '英伟达美股盘前大涨5% 芯片板块全线上涨' },
  ];
  const dedup2 = deduplicateNews(dupBatch2);
  const bigramA = getBigrams(dupBatch2[0].title);
  const bigramB = getBigrams(dupBatch2[1].title);
  let inter = 0;
  for (const b of bigramA) if (bigramB.has(b)) inter++;
  const union = bigramA.size + bigramB.size - inter;
  const jaccardScore = inter / union;

  logResult('SUITE 3', 'Test 3.2 High-Overlap Chinese News Deduplication', dedup2.length === 1, `Jaccard score: ${jaccardScore.toFixed(3)} (Threshold > 0.6). Deduplicated: ${dedup2.length === 1}`);

  // Test 3.3: Edge Cases - Empty & 1-character Titles
  const emptyBatch = [
    { title: '' },
    { title: '' },
    { title: 'A' },
    { title: 'A' }
  ];
  const dedupEmpty = deduplicateNews(emptyBatch);
  // Note: empty strings produce 0 bigrams, union=0 -> jaccard=0 -> NOT deduplicated!
  const emptyDeduplicated = dedupEmpty.length < emptyBatch.length;
  logResult('SUITE 3', 'Test 3.3 Edge Case: Empty & 1-char Titles Handling', emptyDeduplicated, `Input 4 items (2 empty, 2 single-char) -> Output ${dedupEmpty.length} items. Note: empty titles jaccard=0 so not merged!`, !emptyDeduplicated);


  // ---------------------------------------------------------
  // SUITE 4: Sentiment Scoring & Keyword Detection Stress Harness
  // ---------------------------------------------------------
  console.log('\n--- SUITE 4: Sentiment Engine Stress Harness & Bug Detection ---');

  // Test 4.1: News Keyword Category Priority & Relevance Scoring
  const newsItem1 = calculateScoreAndSentiment('NVDA 发布的 AI 芯片带动财报营收超预期');
  const newsPass1 = newsItem1.category === 'tech' && newsItem1.relevanceScore >= 95 && newsItem1.impact === 'positive';
  logResult('SUITE 4', 'Test 4.1 News Keyword Scoring & Tech Category Priority', newsPass1, `Category: ${newsItem1.category}, Score: ${newsItem1.relevanceScore}, Impact: ${newsItem1.impact}, Keywords: [${newsItem1.keywords.join(', ')}]`);

  // Test 4.2: News Negation Pattern Defect (Bag-of-Words Limitation)
  const newsNegation = calculateScoreAndSentiment('美联储表示暂不降息 季度业绩未能超预期');
  // Contains "降息" (pos) and "超预期" (pos), but preceded by "暂不" and "未能".
  const newsNegationDefect = newsNegation.impact === 'positive';
  logResult('SUITE 4', 'Test 4.2 News Negation Flaw (False Positive Sentiment)', newsNegationDefect, `Title: "美联储表示暂不降息 季度业绩未能超预期" -> Impact evaluated as "${newsNegation.impact}" (Expected: negative/neutral)`, newsNegationDefect);

  // Test 4.3: Social Sentiment Un-bounded Regex Bug (CRITICAL BUG DETECTION)
  console.log('\n--- Empirical Testing of Social Sentiment Un-bounded Regex Bug ---');
  
  const falsePositiveSentences = [
    { text: 'Computer hardware shipments increased this quarter', triggerWord: 'computer -> /put/i', expected: 'neutral/bullish' },
    { text: 'The company reported strong output growth', triggerWord: 'output -> /put/i', expected: 'bullish' },
    { text: 'Input costs were lower than expected', triggerWord: 'input -> /put/i', expected: 'bullish' },
    { text: 'The conference calling will take place this afternoon', triggerWord: 'calling -> /call/i', expected: 'neutral' },
    { text: 'Executives called for further restructuring', triggerWord: 'called -> /call/i', expected: 'neutral' },
    { text: 'The company faces a prolonged market slowdown', triggerWord: 'prolonged -> /long/i', expected: 'bearish' },
    { text: 'Our mission is to expand in Europe', triggerWord: 'mission -> /miss/i', expected: 'neutral' },
  ];

  let totalFalsePositives = 0;
  for (const testCase of falsePositiveSentences) {
    const res = analyzePostSentiment(testCase.text);
    const hitBull = res.bullHits > 0;
    const hitBear = res.bearHits > 0;
    const isFlawed = (res.sentiment !== testCase.expected && !testCase.expected.includes(res.sentiment));
    
    if (hitBull || hitBear) {
      totalFalsePositives++;
      console.log(`   [FAIL SCENARIO] Text: "${testCase.text}"`);
      console.log(`                   Matches: bullHits=${res.bullHits}, bearHits=${res.bearHits} (Triggered by: ${testCase.triggerWord})`);
      console.log(`                   Calculated sentiment: ${res.sentiment} (score: ${res.sentimentScore}) | Expected: ${testCase.expected}\n`);
    }
  }

  const socialRegexDefectFound = totalFalsePositives > 0;
  logResult('SUITE 4', 'Test 4.3 Social Sentiment Un-bounded Regex False Positives', !socialRegexDefectFound, `Found ${totalFalsePositives} / ${falsePositiveSentences.length} false positive matches caused by un-bounded English regexes (/call/i, /put/i, /moon/i, /long/i, /miss/i)`);

  // ---------------------------------------------------------
  // SUMMARY REPORT
  // ---------------------------------------------------------
  console.log('\n=====================================================');
  console.log(` VERIFICATION COMPLETE: Passed: ${results.passed}, Warnings: ${results.warnings}, Failed: ${results.failed}`);
  console.log('=====================================================\n');

  return results;
}

runTests().catch(err => {
  console.error('Fatal execution error:', err);
  process.exit(1);
});
