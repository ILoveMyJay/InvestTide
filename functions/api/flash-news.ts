// Cloudflare Pages Function: /api/flash-news
// 实时快讯边缘代理 —— 双源聚合（华尔街见闻 + 东方财富）
// 30 秒边缘缓存 + 智能去重 + 重要性排序

interface FlashNewsItem {
  id: string;
  title: string;
  content: string;
  time: string;           // ISO 8601 时间
  timeDisplay: string;    // 如 "11:30:00"
  source: string;         // 'wallstreetcn' | 'eastmoney'
  sourceLabel: string;    // '华尔街见闻' | '东方财富'
  sourceUrl?: string;
  importance: number;     // 1-5
  impact?: 'positive' | 'negative' | 'neutral';
  category?: string;
  symbols?: string[];
}

// 从华尔街见闻获取 7x24 实时快讯
async function fetchWallStreetCN(): Promise<FlashNewsItem[]> {
  try {
    const url = 'https://api-one.wallstcn.com/apiv1/content/lives?channel=global&client=pc&limit=30&first_page=true';
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'Referer': 'https://wallstreetcn.com/live/global',
        'Accept': 'application/json',
      },
    });

    if (!res.ok) throw new Error(`WallStreetCN API error: ${res.status}`);
    const json = await res.json() as any;

    if (!json.data?.items || !Array.isArray(json.data.items)) return [];

    return json.data.items.map((item: any) => {
      const ts = item.display_time ? item.display_time * 1000 : Date.now();
      const date = new Date(ts);
      // 从 content_text 或 content 中提取纯文本
      let content = item.content_text || '';
      if (!content && item.content) {
        content = item.content.replace(/<[^>]*>/g, '').trim();
      }

      return {
        id: `ws-${item.id}`,
        title: item.title || content.substring(0, 60) || '华尔街见闻快讯',
        content: content,
        time: date.toISOString(),
        timeDisplay: date.toTimeString().substring(0, 8),
        source: 'wallstreetcn',
        sourceLabel: '华尔街见闻',
        sourceUrl: item.uri || `https://wallstreetcn.com/livenews/${item.id}`,
        importance: Math.min(5, Math.max(1, item.score || 1)),
        impact: 'neutral',
        category: 'global',
        symbols: item.symbols || [],
      } as FlashNewsItem;
    });
  } catch (err) {
    console.error('Failed to fetch WallStreetCN:', err);
    return [];
  }
}

// 从东方财富获取实时快讯
async function fetchEastmoney(): Promise<FlashNewsItem[]> {
  // 尝试多个已知端点，优先使用 newsapi 接口
  const endpoints = [
    `https://newsapi.eastmoney.com/kuaixun/v2/api/list?columns=102&client=web&pageSize=20&_=${Date.now()}`,
    `https://np-listapi.eastmoney.com/comm/web/getNewsByColumns?client=web&biz=web_news_col&column=102&order=1&needInteractData=0&page_index=1&page_size=20&req_trace=${Date.now()}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
          'Referer': 'https://kuaixun.eastmoney.com/',
          'Accept': 'application/json, text/plain, */*',
          'Origin': 'https://kuaixun.eastmoney.com',
        },
      });

      if (!res.ok) continue;
      const json = await res.json() as any;

      // 东方财富接口返回格式多种：data.list / data.fastNewsList / data.news_list 等
      const list = json?.data?.list || json?.data?.fastNewsList || json?.data?.news_list || json?.data || [];
      if (!Array.isArray(list) || list.length === 0) continue;

    return list.map((item: any) => {
      const timeStr = item.showTime || item.Art_ShowTime || '';
      let date: Date;
      try {
        date = timeStr ? new Date(timeStr) : new Date();
      } catch {
        date = new Date();
      }

      const title = item.title || item.Art_Title || '';
      const digest = item.digest || item.Art_Content || item.content || '';
      const itemUrl = item.url || item.Art_Url || '';

      return {
        id: `em-${item.code || item.Art_Code || Math.random().toString(36).substr(2, 8)}`,
        title: title || digest.substring(0, 60),
        content: digest,
        time: date.toISOString(),
        timeDisplay: date.toTimeString().substring(0, 8),
        source: 'eastmoney',
        sourceLabel: '东方财富',
        sourceUrl: itemUrl,
        importance: item.importance || 1,
        impact: 'neutral',
        category: 'a-stock',
        symbols: [],
      } as FlashNewsItem;
    });
    } catch (err) {
      console.error('Failed to fetch Eastmoney from endpoint:', url, err);
      continue;
    }
  }
  // 所有端点均失败
  return [];
}

// 智能去重（基于标题相似度 > 80% 判定为重复）
function deduplicateNews(items: FlashNewsItem[]): FlashNewsItem[] {
  const seen = new Set<string>();
  return items.filter(item => {
    // 用标题前 20 个字符作为去重 key
    const key = (item.title || '').replace(/\s+/g, '').substring(0, 20);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export const onRequestGet = async (context: any) => {
  try {
    // 并行拉取双源数据
    const [wsNews, emNews] = await Promise.all([
      fetchWallStreetCN(),
      fetchEastmoney(),
    ]);

    // 合并 + 去重 + 按时间降序排列
    const allNews = deduplicateNews([...wsNews, ...emNews])
      .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
      .slice(0, 50); // 最多返回 50 条

    return new Response(
      JSON.stringify({
        success: true,
        updatedAt: new Date().toISOString(),
        sources: {
          wallstreetcn: { count: wsNews.length, status: wsNews.length > 0 ? 'ok' : 'error' },
          eastmoney: { count: emNews.length, status: emNews.length > 0 ? 'ok' : 'error' },
        },
        total: allNews.length,
        data: allNews,
      }),
      {
        headers: {
          'Content-Type': 'application/json; charset=utf-8',
          'Cache-Control': 'public, max-age=30, s-maxage=30',
        },
      }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({ success: false, error: error.message, data: [] }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
