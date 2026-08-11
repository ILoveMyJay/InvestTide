// functions/api/news.ts
// 全球多源 AI 新闻搜索与聚合 Engine Edge API (SerpAPI / Tavily / Bocha + 东财 / 华尔街见闻 / CNBC 平滑降级)

interface Env {
  SERPAPI_API_KEY?: string;
  TAVILY_API_KEY?: string;
  BOCHA_API_KEY?: string;
}

export interface NewsItem {
  id: string;
  title: string;
  content: string;
  summary?: string;
  url: string;
  source: string;
  sourceType: 'ai_search' | 'rss' | 'live_flash' | 'financial_media';
  publishedAt: string;
  timeDisplay: string;
  relevanceScore: number;
  impact: 'positive' | 'negative' | 'neutral';
  category: 'tech' | 'macro' | 'policy' | 'earnings' | 'ma' | 'general';
  relatedSymbols?: string[];
  keywords?: string[];
}

// ── 关键词规则与情感倾向分析 ──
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

const POSITIVE_PATTERNS = [/降息/, /超预期/, /\bbeat\b/i, /上涨/, /大涨/, /新高/, /突破/, /利好/, /增长/, /反弹/, /surging/i, /soaring/i];
const NEGATIVE_PATTERNS = [/加息/, /\bmiss\b/i, /下跌/, /暴跌/, /重挫/, /崩盘/, /利空/, /下滑/, /衰退/, /制裁/, /管制/, /plunge/i, /slump/i];

function calculateScoreAndSentiment(title: string, content: string = '') {
  const text = `${title} ${content}`;
  let score = 0;
  let category: NewsItem['category'] = 'general';
  const matchedKeywords: string[] = [];

  for (const rule of KEYWORD_RULES) {
    if (rule.pattern.test(text)) {
      score += rule.score;
      const m = text.match(rule.pattern);
      if (m) matchedKeywords.push(m[0]);
      if (category === 'general') category = rule.category as NewsItem['category'];
    }
  }

  let pos = 0, neg = 0;
  for (const p of POSITIVE_PATTERNS) if (p.test(text)) pos++;
  for (const n of NEGATIVE_PATTERNS) if (n.test(text)) neg++;
  const impact = pos > neg ? 'positive' : neg > pos ? 'negative' : 'neutral';

  return {
    relevanceScore: Math.min(100, score || 20),
    category,
    impact: impact as NewsItem['impact'],
    keywords: [...new Set(matchedKeywords)]
  };
}

// ── Bigram Jaccard 去重 ──
function getBigrams(text: string): Set<string> {
  const norm = (text || '').toLowerCase().replace(/\s+/g, '');
  const set = new Set<string>();
  if (norm.length < 2) return set;
  for (let i = 0; i < norm.length - 1; i++) set.add(norm.slice(i, i + 2));
  return set;
}

function deduplicateNews(items: NewsItem[]): NewsItem[] {
  const result: NewsItem[] = [];
  const bigramList: Set<string>[] = [];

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

// ── 数据源抓取模块 ──

// 1. SerpAPI (Google News)
async function fetchSerpAPI(query: string, apiKey: string): Promise<NewsItem[]> {
  try {
    const url = `https://serpapi.com/search.json?engine=google_news&q=${encodeURIComponent(query)}&api_key=${apiKey}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const results = json.news_results || [];

    return results.map((item: any) => {
      const dateStr = item.date || new Date().toISOString();
      const dateObj = new Date(dateStr);
      const meta = calculateScoreAndSentiment(item.title || '', item.snippet || '');
      return {
        id: `serp-${Math.random().toString(36).substring(2, 9)}`,
        title: item.title,
        content: item.snippet || item.title,
        summary: item.snippet,
        url: item.link || 'https://news.google.com',
        source: item.source?.name ? `SerpAPI (${item.source.name})` : 'SerpAPI (Google News)',
        sourceType: 'ai_search',
        publishedAt: isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString(),
        timeDisplay: isNaN(dateObj.getTime()) ? new Date().toTimeString().substring(0, 8) : dateObj.toTimeString().substring(0, 8),
        ...meta
      } as NewsItem;
    });
  } catch { return []; }
}

// 2. Tavily Search API
async function fetchTavily(query: string, apiKey: string): Promise<NewsItem[]> {
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, query, topic: 'news', search_depth: 'basic', max_results: 15 }),
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const results = json.results || [];

    return results.map((item: any) => {
      const dateObj = item.published_date ? new Date(item.published_date) : new Date();
      const meta = calculateScoreAndSentiment(item.title || '', item.content || '');
      return {
        id: `tavily-${Math.random().toString(36).substring(2, 9)}`,
        title: item.title,
        content: item.content || item.title,
        summary: item.content?.substring(0, 150),
        url: item.url || 'https://tavily.com',
        source: 'Tavily Financial Search',
        sourceType: 'ai_search',
        publishedAt: isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString(),
        timeDisplay: isNaN(dateObj.getTime()) ? new Date().toTimeString().substring(0, 8) : dateObj.toTimeString().substring(0, 8),
        ...meta
      } as NewsItem;
    });
  } catch { return []; }
}

// 3. Bocha AI Search (博查 AI 搜索)
async function fetchBocha(query: string, apiKey: string): Promise<NewsItem[]> {
  try {
    const res = await fetch('https://api.bochaai.com/v1/web-search', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, fresh: 'oneWeek', count: 15 }),
      signal: AbortSignal.timeout(4000)
    });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const list = json.data?.webPages?.value || [];

    return list.map((item: any) => {
      const dateObj = item.dateLastCrawled ? new Date(item.dateLastCrawled) : new Date();
      const meta = calculateScoreAndSentiment(item.name || '', item.snippet || '');
      return {
        id: `bocha-${Math.random().toString(36).substring(2, 9)}`,
        title: item.name,
        content: item.snippet || item.name,
        summary: item.snippet,
        url: item.url || 'https://bochaai.com',
        source: '博查 AI 搜索 (Bocha)',
        sourceType: 'ai_search',
        publishedAt: isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString(),
        timeDisplay: isNaN(dateObj.getTime()) ? new Date().toTimeString().substring(0, 8) : dateObj.toTimeString().substring(0, 8),
        ...meta
      } as NewsItem;
    });
  } catch { return []; }
}

// 4. 免 Key 降级数据源：华尔街见闻 7x24 快讯
async function fetchWallStreetCN(): Promise<NewsItem[]> {
  try {
    const res = await fetch('https://api-one.wallstcn.com/apiv1/content/lives?channel=global&client=pc&limit=30', {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://wallstreetcn.com/live/global' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const items = json.data?.items || [];

    return items.map((item: any) => {
      const ts = item.display_time ? item.display_time * 1000 : Date.now();
      const dateObj = new Date(ts);
      let content = item.content_text || (item.content ? item.content.replace(/<[^>]*>/g, '').trim() : '');
      const meta = calculateScoreAndSentiment(item.title || content.substring(0, 50), content);

      return {
        id: `ws-${item.id}`,
        title: item.title || content.substring(0, 60) || '华尔街见闻快讯',
        content,
        summary: content.substring(0, 120),
        url: item.uri || `https://wallstreetcn.com/livenews/${item.id}`,
        source: '华尔街见闻 7x24',
        sourceType: 'live_flash',
        publishedAt: dateObj.toISOString(),
        timeDisplay: dateObj.toTimeString().substring(0, 8),
        ...meta
      } as NewsItem;
    });
  } catch { return []; }
}

// 5. 免 Key 降级数据源：东方财富新闻与快讯
async function fetchEastMoney(): Promise<NewsItem[]> {
  try {
    const url = `https://newsapi.eastmoney.com/kuaixun/v2/api/list?columns=102,350,351,352&client=web&pageSize=25&_=${Date.now()}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0', 'Referer': 'https://kuaixun.eastmoney.com/' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const list = json.data?.list || json.data?.fastNewsList || json.data || [];

    return list.map((item: any) => {
      const timeStr = item.showTime || item.Art_ShowTime || '';
      const dateObj = timeStr ? new Date(timeStr) : new Date();
      const title = item.title || item.Art_Title || '';
      const digest = item.digest || item.Art_Content || item.content || '';
      const meta = calculateScoreAndSentiment(title || digest.substring(0, 50), digest);

      return {
        id: `em-${item.code || item.Art_Code || Math.random().toString(36).substring(2, 8)}`,
        title: title || digest.substring(0, 60),
        content: digest,
        summary: digest.substring(0, 120),
        url: item.url || item.Art_Url || 'https://kuaixun.eastmoney.com/',
        source: '东方财富网',
        sourceType: 'financial_media',
        publishedAt: isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString(),
        timeDisplay: isNaN(dateObj.getTime()) ? new Date().toTimeString().substring(0, 8) : dateObj.toTimeString().substring(0, 8),
        ...meta
      } as NewsItem;
    });
  } catch { return []; }
}

// 6. 免 Key 降级数据源：CNBC RSS Feed
async function fetchCNBC(query: string): Promise<NewsItem[]> {
  try {
    const url = `https://search.cnbc.com/rs/search/combined:rss?q=${encodeURIComponent(query)}&partnerId=2000`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' },
      signal: AbortSignal.timeout(3500)
    });
    if (!res.ok) return [];
    const xmlText = await res.text();
    const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/gi) || [];
    const items: NewsItem[] = [];

    for (const itemXml of itemMatches.slice(0, 15)) {
      const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
      const linkMatch = itemXml.match(/<link>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/link>/i);
      const descMatch = itemXml.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);
      const pubDateMatch = itemXml.match(/<pubDate>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/pubDate>/i);

      const title = titleMatch ? titleMatch[1].trim() : '';
      const link = linkMatch ? linkMatch[1].trim() : 'https://www.cnbc.com/';
      const rawDesc = descMatch ? descMatch[1].replace(/<[^>]*>/g, '').trim() : title;
      const pubDateStr = pubDateMatch ? pubDateMatch[1].trim() : '';
      const dateObj = pubDateStr ? new Date(pubDateStr) : new Date();

      if (title) {
        const meta = calculateScoreAndSentiment(title, rawDesc);
        items.push({
          id: `cnbc-${Math.random().toString(36).substring(2, 9)}`,
          title,
          content: rawDesc,
          summary: rawDesc.substring(0, 120),
          url: link,
          source: 'CNBC',
          sourceType: 'rss',
          publishedAt: isNaN(dateObj.getTime()) ? new Date().toISOString() : dateObj.toISOString(),
          timeDisplay: isNaN(dateObj.getTime()) ? new Date().toTimeString().substring(0, 8) : dateObj.toTimeString().substring(0, 8),
          ...meta
        });
      }
    }
    return items;
  } catch { return []; }
}

// ── 主 Request 处理函数 ──
export const onRequestGet = async (context: { request: Request; env: Env }) => {
  try {
    const url = new URL(context.request.url);
    const query = url.searchParams.get('q') || url.searchParams.get('query') || url.searchParams.get('symbol') || 'AI 科技 美股';
    const category = url.searchParams.get('category') || 'all';
    const limit = Math.min(100, parseInt(url.searchParams.get('limit') || '30', 10));

    const sourcePromises: Promise<{ name: string; items: NewsItem[] }>[] = [];
    const sourceStatus: Record<string, { status: string; count: number }> = {};

    // 尝试 API Key 增值源
    if (context.env?.SERPAPI_API_KEY) {
      sourcePromises.push(fetchSerpAPI(query, context.env.SERPAPI_API_KEY).then(items => ({ name: 'serpapi', items })));
    } else {
      sourceStatus.serpapi = { status: 'unconfigured', count: 0 };
    }

    if (context.env?.TAVILY_API_KEY) {
      sourcePromises.push(fetchTavily(query, context.env.TAVILY_API_KEY).then(items => ({ name: 'tavily', items })));
    } else {
      sourceStatus.tavily = { status: 'unconfigured', count: 0 };
    }

    if (context.env?.BOCHA_API_KEY) {
      sourcePromises.push(fetchBocha(query, context.env.BOCHA_API_KEY).then(items => ({ name: 'bocha', items })));
    } else {
      sourceStatus.bocha = { status: 'unconfigured', count: 0 };
    }

    // 始终并发触发免费零配置降级源（华尔街见闻、东方财富、CNBC）
    sourcePromises.push(fetchWallStreetCN().then(items => ({ name: 'wallstreetcn', items })));
    sourcePromises.push(fetchEastMoney().then(items => ({ name: 'eastmoney', items })));
    sourcePromises.push(fetchCNBC(query).then(items => ({ name: 'cnbc', items })));

    const results = await Promise.all(sourcePromises);
    let rawItems: NewsItem[] = [];
    let apiKeysSuccessCount = 0;

    for (const res of results) {
      sourceStatus[res.name] = { status: res.items.length > 0 ? 'ok' : 'error', count: res.items.length };
      if (['serpapi', 'tavily', 'bocha'].includes(res.name) && res.items.length > 0) {
        apiKeysSuccessCount++;
      }
      rawItems.push(...res.items);
    }

    // 排序 -> 去重 -> 筛选
    rawItems.sort((a, b) => b.relevanceScore - a.relevanceScore || new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
    let processed = deduplicateNews(rawItems);
    if (category !== 'all') {
      processed = processed.filter(item => item.category === category);
    }

    const finalItems = processed.slice(0, limit);

    return new Response(
      JSON.stringify({
        success: true,
        query,
        updatedAt: new Date().toISOString(),
        fallbackUsed: apiKeysSuccessCount === 0,
        activeSources: Object.keys(sourceStatus).filter(k => sourceStatus[k].count > 0),
        sourceStatus,
        total: finalItems.length,
        data: finalItems,
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=60',
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message, data: [] }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }
};
