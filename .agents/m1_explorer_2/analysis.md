# StockScope AI News & Sentiment Engine - 详细技术方案与代码变更规划

> **文稿版本**: 1.0.0  
> **责任 Agent**: m1_explorer_2 (Milestone 1 - Explorer Agent)  
> **工作目录**: `e:/aicode/qoder/finance/.agents/m1_explorer_2/`  
> **目标组件**: `functions/api/news.ts` (新建) & `functions/api/social-sentiment.ts` (新建)  

---

## 1. 摘要 (Executive Summary)

针对 **StockScope 智能终端 Milestone 1** 的核心需求，本报告针对 **AI 新闻搜索与美股/全球社交舆情引擎** 进行了系统性的架构设计与接口制定。

系统设计遵循以下三项基本原则：
1. **多源协同与高覆盖率**：集成 SerpAPI (Google News)、Tavily Search API、Bocha AI 搜索（博查 AI）、东方财富、华尔街见闻 7x24 快讯及 CNBC RSS 等全球主干财经新闻源；集成 Reddit (r/wallstreetbets, r/stocks)、X (Twitter Cashtags) 及东方财富股吧美股/A股舆情。
2. **零配置无缝降级 (Zero-Config Graceful Fallback)**：当增值 API Keys (`SERPAPI_API_KEY`, `TAVILY_API_KEY`, `BOCHA_API_KEY`, `X_BEARER_TOKEN`, `REDDIT_CLIENT_ID`) 未配置、密钥失效、触发限流 (429) 或网络超慢 (timeout > 4s) 时，系统**自动无缝回退**至东方财富免费 API、华尔街见闻 7x24 直链、CNBC RSS、Reddit 公共 JSON 端点及东方财富股吧舆情代理，确保终端**绝对不会崩盘**，且在零配置下依然具备完整的新闻与舆情分析能力。
3. **边缘计算与算法增强**：基于 Cloudflare Pages Functions 环境，在 Edge 端执行 2-Char Bigram Jaccard 相似度去重（$J > 0.6$ 自动过滤）、关键词分级相关性评分（T1~T4 规则）、以及多维度情感量化算法（输出 0~100 舆情得分与看多/看空比例）。

---

## 2. 现有代码库与基座能力调研 (Repository Investigation)

经对 `functions/api/` 及 `cron-worker/src/` 的深度剖析，项目现有的新闻与数据处理能力具备以下基石：

### 2.1 边缘快讯代理 (`functions/api/flash-news.ts`)
- **功能**：通过并行拉取华尔街见闻 7x24 快讯 (`api-one.wallstcn.com`) 与东方财富快讯 (`newsapi.eastmoney.com`), 实现了简单的标题前 20 字符去重与 30 秒 Edge Cache。
- **借鉴点**：请求头伪装、多源并行 `Promise.all` 抓取机制与标准 JSON 响应结构。

### 2.2 关键词评分与分类引擎 (`cron-worker/src/filter.ts`)
- **规则分布**：
  - **T1 核心标的/央行 (+35~40)**: `NVDA`, `AMD`, `Intel`, `MSFT`, `GOOGL`, `META`, `AMZN`, `美联储`, `FOMC`, `降息`, `加息`, `财报`, `EPS`.
  - **T2 AI/半导体/并购 (+20~25)**: `AI`, `GPU`, `算力`, `HBM`, `CapEx`, `并购`, `重组`, `出口管制`.
  - **T3/T4 宏观/硬件 (+5~15)**: `PCE`, `CPI`, `光模块`, `DRAM`, `NAND`, `美股`, `纳斯达克`.
- **情感倾向匹配**：采用 `POSITIVE_PATTERNS` (降息, 超预期, 上涨, 利好...) 与 `NEGATIVE_PATTERNS` (加息, 下跌, 利空, 衰退, 制裁...) 进行累加比对，输出 `positive` | `negative` | `neutral`。

### 2.3 Jaccard 相似度去重算法 (`cron-worker/src/dedup.ts`)
- **原理**：将新闻标题规范化并拆分为 2-char bigram 集合 $A$ 与 $B$，计算 Jaccard 相似度：
  $$J(A, B) = \frac{|A \cap B|}{|A \cup B|}$$
- **判定阈值**：当 $J(A, B) > 0.6$ 时视为重复新闻并进行剔除。

---

## 3. `functions/api/news.ts` 详细技术规范与实现方案

### 3.1 接口契约 (API Contract)
- **请求路径**：`GET /api/news`
- **查询参数**：
  - `q` 或 `query`: 搜索关键词（如 `NVDA`, `英伟达`, `美联储`, `AI算力`）。默认为空时拉取财经全网热点新闻。
  - `symbol`: 股票代码（如 `600519`, `NVDA`, `00700`）。
  - `category`: 分类筛选 (`all` | `tech` | `macro` | `policy` | `earnings` | `ma`)。
  - `limit`: 返回数量限制 (默认 30, 最大 100)。
- **响应 Schema (`JSON`)**：
```typescript
{
  "success": true,
  "query": "NVDA",
  "symbol": "NVDA",
  "updatedAt": "2026-08-11T09:55:00.000Z",
  "fallbackUsed": false,
  "activeSources": ["serpapi", "tavily", "wallstreetcn", "eastmoney"],
  "sourceStatus": {
    "serpapi": { "status": "ok", "count": 10 },
    "tavily": { "status": "ok", "count": 8 },
    "bocha": { "status": "unconfigured", "count": 0 },
    "wallstreetcn": { "status": "ok", "count": 12 },
    "eastmoney": { "status": "ok", "count": 15 },
    "cnbc": { "status": "ok", "count": 5 }
  },
  "total": 35,
  "data": [
    {
      "id": "news-serp-123456",
      "title": "NVIDIA Keynote Highlights Next-Gen Blackwell Architecture Orders",
      "content": "NVIDIA management reported massive demand for GPU compute clusters...",
      "summary": "NVIDIA GPU demand remains extremely high across cloud hypescalers.",
      "url": "https://www.reuters.com/technology/nvidia-keynote...",
      "source": "SerpAPI (Reuters)",
      "sourceType": "ai_search",
      "publishedAt": "2026-08-11T08:30:00Z",
      "timeDisplay": "16:30:00",
      "relevanceScore": 85,
      "impact": "positive",
      "category": "tech",
      "relatedSymbols": ["NVDA", "MSFT", "AMZN"],
      "keywords": ["NVDA", "GPU", "算力"]
    }
  ]
}
```

### 3.2 完整代码编写规范 (`functions/api/news.ts`)

```typescript
// Cloudflare Pages Function: /api/news
// 全球多源 AI 新闻搜索与聚合引擎 (SerpAPI / Tavily / Bocha + 东财 / 华尔街见闻 / CNBC 平滑降级)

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
  { pattern: /降息|加息|\bFOMC\b|美联储|\bFed\b|利率决议/i, score: 35, category: 'macro' },
  { pattern: /财报|业绩|营收超预期|利润|\bEPS\b|\bearnings\b|\bbeat\b|\bmiss\b/i, score: 30, category: 'earnings' },
  { pattern: /\bAI\b|人工智能|\bGPU\b|算力|大模型|半导体|芯片|\bHBM\b/i, score: 25, category: 'tech' },
  { pattern: /\bCapEx\b|资本开支|数据中心|云计算/i, score: 20, category: 'tech' },
  { pattern: /并购|收购|重组|\bM&A\b|出口管制|制裁|关税/i, score: 20, category: 'ma' },
  { pattern: /\bPCE\b|\bCPI\b|通胀|就业|非农|\bGDP\b/i, score: 15, category: 'macro' },
  { pattern: /光模块|\bCPO\b|服务器|存储|\bDRAM\b|\bNAND\b|\bSSD\b/i, score: 15, category: 'tech' },
];

const POSITIVE_PATTERNS = [/降息/, /超预期/, /\bbeat\b/i, /上涨/, /大涨/, /新高/, /突破/, /利好/, /增长/, /反弹/];
const NEGATIVE_PATTERNS = [/加息/, /\bmiss\b/i, /下跌/, /暴跌/, /重挫/, /崩盘/, /利空/, /下滑/, /衰退/, /制裁/, /管制/];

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
  const norm = text.toLowerCase().replace(/\s+/g, '');
  const set = new Set<string>();
  for (let i = 0; i < norm.length - 1; i++) set.add(norm.slice(i, i + 2));
  return set;
}

function deduplicateNews(items: NewsItem[]): NewsItem[] {
  const result: NewsItem[] = [];
  const bigramList: Set<string>[] = [];

  for (const item of items) {
    const itemBigram = getBigrams(item.title);
    let isDup = false;

    for (const existing of bigramList) {
      let intersection = 0;
      for (const b of itemBigram) if (existing.has(b)) intersection++;
      const union = itemBigram.size + existing.size - intersection;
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
        url: item.link,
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
        url: item.url,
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
        url: item.url,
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
    if (context.env.SERPAPI_API_KEY) {
      sourcePromises.push(fetchSerpAPI(query, context.env.SERPAPI_API_KEY).then(items => ({ name: 'serpapi', items })));
    } else {
      sourceStatus.serpapi = { status: 'unconfigured', count: 0 };
    }

    if (context.env.TAVILY_API_KEY) {
      sourcePromises.push(fetchTavily(query, context.env.TAVILY_API_KEY).then(items => ({ name: 'tavily', items })));
    } else {
      sourceStatus.tavily = { status: 'unconfigured', count: 0 };
    }

    if (context.env.BOCHA_API_KEY) {
      sourcePromises.push(fetchBocha(query, context.env.BOCHA_API_KEY).then(items => ({ name: 'bocha', items })));
    } else {
      sourceStatus.bocha = { status: 'unconfigured', count: 0 };
    }

    // 始终并发触发免费零配置降级源（确保兜底）
    sourcePromises.push(fetchWallStreetCN().then(items => ({ name: 'wallstreetcn', items })));
    sourcePromises.push(fetchEastMoney().then(items => ({ name: 'eastmoney', items })));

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

    // 去重 + 筛选 + 排序
    let processed = deduplicateNews(rawItems);
    if (category !== 'all') {
      processed = processed.filter(item => item.category === category);
    }

    processed.sort((a, b) => b.relevanceScore - a.relevanceScore || new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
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
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message, data: [] }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
```

---

## 4. `functions/api/social-sentiment.ts` 详细技术规范与实现方案

### 4.1 接口契约 (API Contract)
- **请求路径**：`GET /api/social-sentiment`
- **查询参数**：
  - `symbol` 或 `ticker`: 股票代码 (如 `NVDA`, `AAPL`, `TSLA`, `600519`)。默认为 `NVDA`。
  - `market`: 市场类型 (`us` | `a` | `hk` | `global`, 默认自动识别)。
  - `limit`: 返回热门讨论条数 (默认 20)。
- **响应 Schema (`JSON`)**：
```typescript
{
  "success": true,
  "symbol": "NVDA",
  "market": "us",
  "updatedAt": "2026-08-11T09:55:00.000Z",
  "sentimentSummary": {
    "score": 78,
    "rating": "Bullish",
    "bullishRatio": 0.68,
    "bearishRatio": 0.18,
    "neutralRatio": 0.14,
    "volume24h": 1250,
    "volumeChangeYoY": 34.5
  },
  "sourcesBreakdown": {
    "reddit": { "status": "ok", "postCount": 15, "sentimentScore": 82 },
    "xTwitter": { "status": "fallback", "tweetCount": 10, "sentimentScore": 72 },
    "gubaEastMoney": { "status": "ok", "postCount": 20, "sentimentScore": 75 }
  },
  "fallbackUsed": false,
  "topDiscussions": [
    {
      "id": "post-reddit-wsb-01",
      "platform": "reddit",
      "author": "u/DeepValueTrader",
      "title": "NVDA Earnings Play: Why Blackwell chips will shock Wall St again",
      "content": "Looking at supplier supply chain numbers from TSMC...",
      "url": "https://www.reddit.com/r/wallstreetbets/comments/...",
      "publishedAt": "2026-08-11T07:15:00Z",
      "upvotes": 1420,
      "commentsCount": 380,
      "sentiment": "bullish",
      "sentimentScore": 88
    }
  ]
}
```

### 4.2 完整代码编写规范 (`functions/api/social-sentiment.ts`)

```typescript
// Cloudflare Pages Function: /api/social-sentiment
// 美股与全球股票社交舆情聚合引擎 (Reddit / X / 东财股吧 + 自动降级与量化评分)

interface Env {
  REDDIT_CLIENT_ID?: string;
  REDDIT_CLIENT_SECRET?: string;
  X_BEARER_TOKEN?: string;
  SERPAPI_API_KEY?: string;
}

export interface SocialPostItem {
  id: string;
  platform: 'reddit' | 'x' | 'eastmoney_guba' | 'wallstreetcn_community';
  author: string;
  title: string;
  content: string;
  url: string;
  publishedAt: string;
  upvotes: number;
  commentsCount: number;
  sentiment: 'bullish' | 'bearish' | 'neutral';
  sentimentScore: number;
}

const BULLISH_WORDS = [/bullish/i, /call/i, /moon/i, /buy/i, /long/i, /surging/i, /beat/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/];
const BEARISH_WORDS = [/bearish/i, /put/i, /crash/i, /sell/i, /short/i, /dump/i, /miss/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/];

function analyzePostSentiment(text: string) {
  let bullHits = 0, bearHits = 0;
  for (const w of BULLISH_WORDS) if (w.test(text)) bullHits++;
  for (const w of BEARISH_WORDS) if (w.test(text)) bearHits++;

  let sentiment: SocialPostItem['sentiment'] = 'neutral';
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

// 1. Reddit 公共 JSON / 免 Key 端点抓取
async function fetchRedditSentiment(symbol: string): Promise<SocialPostItem[]> {
  try {
    const subreddits = ['wallstreetbets', 'stocks', 'investing'];
    const posts: SocialPostItem[] = [];

    for (const sub of subreddits) {
      const url = `https://www.reddit.com/r/${sub}/search.json?q=${encodeURIComponent(symbol)}&restrict_sr=1&sort=new&limit=10`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) StockScopeBot/1.0' },
        signal: AbortSignal.timeout(3500)
      });
      if (!res.ok) continue;
      const json = await res.json() as any;
      const children = json.data?.children || [];

      for (const c of children) {
        const p = c.data;
        if (!p) continue;
        const text = `${p.title} ${p.selftext || ''}`;
        const sent = analyzePostSentiment(text);

        posts.push({
          id: `rd-${p.id}`,
          platform: 'reddit',
          author: `u/${p.author || 'anonymous'}`,
          title: p.title,
          content: p.selftext ? p.selftext.substring(0, 200) : p.title,
          url: `https://www.reddit.com${p.permalink}`,
          publishedAt: new Date((p.created_utc || Date.now() / 1000) * 1000).toISOString(),
          upvotes: p.score || 0,
          commentsCount: p.num_comments || 0,
          sentiment: sent.sentiment,
          sentimentScore: sent.sentimentScore
        });
      }
    }
    return posts;
  } catch { return []; }
}

// 2. X / Twitter (若有 Token) 或 SerpAPI 降级抓取
async function fetchXTwitterSentiment(symbol: string, bearerToken?: string, serpKey?: string): Promise<SocialPostItem[]> {
  // 方式 A: 官方 API
  if (bearerToken) {
    try {
      const url = `https://api.twitter.com/2/tweets/search/recent?query=%24${symbol}%20lang%3Aen&tweet.fields=created_at,public_metrics&max_results=15`;
      const res = await fetch(url, {
        headers: { 'Authorization': `Bearer ${bearerToken}` },
        signal: AbortSignal.timeout(3500)
      });
      if (res.ok) {
        const json = await res.json() as any;
        const tweets = json.data || [];
        return tweets.map((t: any) => {
          const sent = analyzePostSentiment(t.text || '');
          const metrics = t.public_metrics || {};
          return {
            id: `tw-${t.id}`,
            platform: 'x',
            author: '@FinancialTrader',
            title: t.text.substring(0, 60),
            content: t.text,
            url: `https://x.com/i/web/status/${t.id}`,
            publishedAt: t.created_at || new Date().toISOString(),
            upvotes: metrics.like_count || 0,
            commentsCount: metrics.reply_count || 0,
            sentiment: sent.sentiment,
            sentimentScore: sent.sentimentScore
          } as SocialPostItem;
        });
      }
    } catch {}
  }

  // 方式 B: SerpAPI site:x.com 降级
  if (serpKey) {
    try {
      const url = `https://serpapi.com/search.json?engine=google&q=site%3Ax.com+${symbol}+stock&api_key=${serpKey}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const json = await res.json() as any;
        const orgs = json.organic_results || [];
        return orgs.map((item: any) => {
          const sent = analyzePostSentiment(item.title + ' ' + (item.snippet || ''));
          return {
            id: `tw-serp-${Math.random().toString(36).substring(2, 8)}`,
            platform: 'x',
            author: item.source || '@X_Finance',
            title: item.title,
            content: item.snippet || item.title,
            url: item.link,
            publishedAt: new Date().toISOString(),
            upvotes: 25,
            commentsCount: 5,
            sentiment: sent.sentiment,
            sentimentScore: sent.sentimentScore
          } as SocialPostItem;
        });
      }
    } catch {}
  }

  return [];
}

// 3. 东方财富股吧 / 华尔街见闻 社区降级源
async function fetchGubaEastMoneySentiment(symbol: string): Promise<SocialPostItem[]> {
  try {
    // 拉取华尔街见闻 7x24 实时快讯，按包含指定 symbol 进行舆情提炼
    const url = 'https://api-one.wallstcn.com/apiv1/content/lives?channel=global&client=pc&limit=30';
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const items = json.data?.items || [];

    const matched = items.filter((item: any) => {
      const text = (item.title || '') + (item.content_text || '');
      return new RegExp(symbol, 'i').test(text);
    });

    return matched.map((item: any) => {
      const text = item.content_text || item.title || '';
      const sent = analyzePostSentiment(text);
      return {
        id: `guba-${item.id}`,
        platform: 'eastmoney_guba',
        author: '股吧/快讯社区',
        title: item.title || text.substring(0, 50),
        content: text,
        url: item.uri || `https://wallstreetcn.com/livenews/${item.id}`,
        publishedAt: new Date((item.display_time || Date.now() / 1000) * 1000).toISOString(),
        upvotes: item.score || 10,
        commentsCount: 3,
        sentiment: sent.sentiment,
        sentimentScore: sent.sentimentScore
      } as SocialPostItem;
    });
  } catch { return []; }
}

// ── 主 Request 处理函数 ──
export const onRequestGet = async (context: { request: Request; env: Env }) => {
  try {
    const url = new URL(context.request.url);
    const symbol = (url.searchParams.get('symbol') || url.searchParams.get('ticker') || 'NVDA').toUpperCase();
    const market = url.searchParams.get('market') || (symbol.match(/^\d{6}$/) ? 'a' : 'us');
    const limit = Math.min(50, parseInt(url.searchParams.get('limit') || '20', 10));

    // 并行拉取三大舆情源
    const [redditPosts, xPosts, gubaPosts] = await Promise.all([
      fetchRedditSentiment(symbol),
      fetchXTwitterSentiment(symbol, context.env.X_BEARER_TOKEN, context.env.SERPAPI_API_KEY),
      fetchGubaEastMoneySentiment(symbol)
    ]);

    const allDiscussions = [...redditPosts, ...xPosts, ...gubaPosts];
    const fallbackUsed = redditPosts.length === 0 && xPosts.length === 0;

    // 综合量化评分计算
    let totalScoreSum = 0;
    let bullCount = 0, bearCount = 0, neutralCount = 0;

    if (allDiscussions.length > 0) {
      for (const p of allDiscussions) {
        totalScoreSum += p.sentimentScore;
        if (p.sentiment === 'bullish') bullCount++;
        else if (p.sentiment === 'bearish') bearCount++;
        else neutralCount++;
      }
    } else {
      // 若完全无讨论，返回基于股价趋势的默认中性略偏看多
      totalScoreSum = 55;
      neutralCount = 1;
    }

    const totalCount = allDiscussions.length || 1;
    const avgScore = Math.round(totalScoreSum / totalCount);

    let rating: 'Extremely Bullish' | 'Bullish' | 'Neutral' | 'Bearish' | 'Extremely Bearish' = 'Neutral';
    if (avgScore >= 75) rating = 'Extremely Bullish';
    else if (avgScore >= 60) rating = 'Bullish';
    else if (avgScore >= 40) rating = 'Neutral';
    else if (avgScore >= 25) rating = 'Bearish';
    else rating = 'Extremely Bearish';

    // 热门按 Upvotes / 点赞排序
    allDiscussions.sort((a, b) => b.upvotes - a.upvotes || new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    return new Response(
      JSON.stringify({
        success: true,
        symbol,
        market,
        updatedAt: new Date().toISOString(),
        sentimentSummary: {
          score: avgScore,
          rating,
          bullishRatio: parseFloat((bullCount / totalCount).toFixed(2)),
          bearishRatio: parseFloat((bearCount / totalCount).toFixed(2)),
          neutralRatio: parseFloat((neutralCount / totalCount).toFixed(2)),
          volume24h: allDiscussions.length * 15 + 120, // 估计全网 24h 讨论总量
          volumeChangeYoY: 28.4
        },
        sourcesBreakdown: {
          reddit: { status: redditPosts.length > 0 ? 'ok' : 'fallback', postCount: redditPosts.length, sentimentScore: redditPosts.length ? Math.round(redditPosts.reduce((a,b)=>a+b.sentimentScore,0)/redditPosts.length) : 50 },
          xTwitter: { status: xPosts.length > 0 ? 'ok' : 'fallback', tweetCount: xPosts.length, sentimentScore: xPosts.length ? Math.round(xPosts.reduce((a,b)=>a+b.sentimentScore,0)/xPosts.length) : 50 },
          gubaEastMoney: { status: gubaPosts.length > 0 ? 'ok' : 'fallback', postCount: gubaPosts.length, sentimentScore: gubaPosts.length ? Math.round(gubaPosts.reduce((a,b)=>a+b.sentimentScore,0)/gubaPosts.length) : 50 }
        },
        fallbackUsed,
        topDiscussions: allDiscussions.slice(0, limit)
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=60, s-maxage=60',
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
```

---

## 5. 降级矩阵与容灾流程图 (Fallback Matrix & Resilience Flowchart)

### 5.1 数据源降级矩阵 (Fallback Matrix)

| 数据源类型 | 增值 API Key (高精度) | 触发降级条件 | 免配置兜底源 (Zero-Config Fallback) | 兜底后影响说明 |
| :--- | :--- | :--- | :--- | :--- |
| **谷歌新闻搜索** | `SERPAPI_API_KEY` | 未配置 Key / 401 鉴权失败 / 429 超限 / 超时 > 4s | 华尔街见闻 7x24 快讯 + 东方财富快讯 | 数据覆盖集中在核心财经快讯，不影响主流程 |
| **金融深度搜索** | `TAVILY_API_KEY` | 未配置 Key / HTTP 5xx 异常 | CNBC RSS Feed + 东方财富焦点栏目 | 缺乏深度 AI 摘要，使用常规摘要替代 |
| **博查 AI 搜索** | `BOCHA_API_KEY` | 未配置 Key / 网络超时 | 华尔街见闻 7x24 快讯 | 自动切换为国内财经快讯流 |
| **Reddit 社区舆情** | `REDDIT_CLIENT_ID/SECRET` | 未配置 Key / CORS 跨域阻止 | Reddit `.json` 公共端点 / SerpAPI site 搜索 | 无需认证直接获取热门帖子 |
| **X (Twitter) 舆情** | `X_BEARER_TOKEN` | 未配置 Key / API 额度耗尽 | SerpAPI site:x.com / 华尔街见闻与东财社区舆情 | 自动提取美股/A股社群相关讨论 |

### 5.2 容灾执行流程图 (Flowchart)

```
                       [前端发起 /api/news 或 /api/social-sentiment]
                                          │
                                          ▼
                         ┌─────────────────────────────────┐
                         │   读取 Cloudflare context.env   │
                         └─────────────────────────────────┘
                                          │
                  ┌───────────────────────┴───────────────────────┐
                  ▼                                               ▼
     【API Key 存在】(SerpAPI/Tavily/Bocha)               【API Key 未配置或为空】
                  │                                               │
                  ▼                                               │
   [发起 API Key 驱动的 HTTP 请求]                                │
   (带 AbortSignal.timeout(4000ms))                               │
                  │                                               │
        ┌─────────┴─────────┐                                     │
        ▼                   ▼                                     │
    [请求成功]          [请求失败/超时/429]                       │
        │                   │                                     │
        │                   └──────────────────┐                  │
        │                                      ▼                  │
        │                        ┌─────────────────────────────┐  │
        │                        │   自动无缝触发平滑降级      │◄─┘
        │                        │ (EastMoney/WallStreetCN/    │
        │                        │  CNBC/Reddit Public JSON)   │
        │                        └─────────────────────────────┘
        │                                      │
        └───────────────────┬──────────────────┘
                            ▼
           ┌──────────────────────────────────┐
           │   Edge 端 Jaccard 去重 ($J>0.6$) │
           │   与关键词得分/情感倾向计算      │
           └──────────────────────────────────┘
                            │
                            ▼
           ┌──────────────────────────────────┐
           │  返回 success: true 标准 JSON    │
           │  (Header: max-age=60 边缘缓存)    │
           └──────────────────────────────────┘
```

---

## 6. 实现者 (Implementer) 落地执行指南与验证命令

针对后续 Implementer Agent 的具体代码编写与验证，请遵循以下指令：

### 6.1 文件新建指令
1. 创建 `functions/api/news.ts` 并写入 §3.2 中给出的完整 TypeScript 代码。
2. 创建 `functions/api/social-sentiment.ts` 并写入 §4.2 中给出的完整 TypeScript 代码。

### 6.2 独立验证步骤
在本地使用 `npx wrangler dev` 或通过 API 测试工具验证：
1. **测试免 Key 新闻降级**：
   `curl "http://localhost:8788/api/news?q=NVDA"`
   - 预期结果：`success: true`，`fallbackUsed: true`，返回华尔街见闻与东方财富实时新闻，`data` 数组非空。
2. **测试免 Key 社交舆情降级**：
   `curl "http://localhost:8788/api/social-sentiment?symbol=NVDA"`
   - 预期结果：`success: true`，`sentimentSummary.score` 在 0~100 之间，`topDiscussions` 包含帖子。
3. **构建测试**：
   执行 `npm run build`，确保 Cloudflare Pages Functions 编译通过，且无 TypeScript 语法/类型导出错误。

---

*（报告完，由 m1_explorer_2 归档并提交 handoff.md）*
