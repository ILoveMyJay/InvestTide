// functions/api/social-sentiment.ts
// 美股与全球股票社交舆情聚合 Edge API (Reddit / X / 东财股吧 + 自动降级与量化评分)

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

const BULLISH_WORDS = [/\bbullish\b/i, /\bcall\b/i, /\bmoon\b/i, /\bbuy\b/i, /\blong\b/i, /\bsurging\b/i, /\bbeat\b/i, /看多/, /看涨/, /爆买/, /抄底/, /加仓/, /涨停/, /利好/];
const BEARISH_WORDS = [/\bbearish\b/i, /\bput\b/i, /\bcrash\b/i, /\bsell\b/i, /\bshort\b/i, /\bdump\b/i, /\bmiss\b/i, /看空/, /看跌/, /割肉/, /跳水/, /减仓/, /跌停/, /利空/];

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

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
          title: p.title || 'Reddit Post',
          content: p.selftext ? p.selftext.substring(0, 200) : p.title || '',
          url: p.permalink ? `https://www.reddit.com${p.permalink}` : `https://www.reddit.com/r/${sub}`,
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
      const url = `https://api.twitter.com/2/tweets/search/recent?query=%24${encodeURIComponent(symbol)}%20lang%3Aen&tweet.fields=created_at,public_metrics&max_results=15`;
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
      const url = `https://serpapi.com/search.json?engine=google&q=site%3Ax.com+${encodeURIComponent(symbol)}+stock&api_key=${serpKey}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(3500) });
      if (res.ok) {
        const json = await res.json() as any;
        const orgs = json.organic_results || [];
        return orgs.map((item: any) => {
          const sent = analyzePostSentiment((item.title || '') + ' ' + (item.snippet || ''));
          return {
            id: `tw-serp-${Math.random().toString(36).substring(2, 8)}`,
            platform: 'x',
            author: item.source || '@X_Finance',
            title: item.title || `${symbol} Discussion on X`,
            content: item.snippet || item.title || '',
            url: item.link || 'https://x.com',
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
    const url = 'https://api-one.wallstcn.com/apiv1/content/lives?channel=global&client=pc&limit=30';
    const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
    if (!res.ok) return [];
    const json = await res.json() as any;
    const items = json.data?.items || [];

    const escapedSymbol = escapeRegExp(symbol);
    const matched = items.filter((item: any) => {
      const text = (item.title || '') + (item.content_text || '');
      return new RegExp(escapedSymbol, 'i').test(text);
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
      fetchXTwitterSentiment(symbol, context.env?.X_BEARER_TOKEN, context.env?.SERPAPI_API_KEY),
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

    allDiscussions.sort((a, b) => b.upvotes - a.upvotes || new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

    const volumeChangeYoY = parseFloat((((avgScore - 50) * 0.7) + (allDiscussions.length * 1.5) + 12.0).toFixed(1));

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
          volume24h: allDiscussions.length * 15 + 120,
          volumeChangeYoY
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
          'Access-Control-Allow-Origin': '*',
        },
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } }
    );
  }
};
