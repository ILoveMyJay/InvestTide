import type { RawNewsItem } from '../types';

/** 东方财富新闻栏目 ID → 描述 */
const COLUMNS = [
  { id: '350', name: '国内财经' },
  { id: '351', name: '国际财经' },
  { id: '352', name: '证券焦点' },
] as const;

const BASE_URL = 'https://np-listapi.eastmoney.com/comm/web/getNewsByColumns';

const HEADERS: HeadersInit = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Referer: 'https://www.eastmoney.com/',
  Accept: 'application/json',
};

interface EastmoneyNewsResponse {
  data?: {
    list?: Array<{
      title: string;
      art_url?: string;
      art_showtime?: string;
    }>;
  };
}

/**
 * 从东方财富获取财经新闻
 *
 * 并行请求 3 个栏目（国内/国际/证券），每个取 20 条
 * 返回统一格式的 RawNewsItem[]
 */
export async function fetchEastmoneyNews(): Promise<RawNewsItem[]> {
  const allItems: RawNewsItem[] = [];

  const fetchColumn = async (columnId: string): Promise<RawNewsItem[]> => {
    const url = new URL(BASE_URL);
    url.searchParams.set('client', 'web');
    url.searchParams.set('biz', 'web_news_col');
    url.searchParams.set('columns', columnId);
    url.searchParams.set('pageNumber', '1');
    url.searchParams.set('pageSize', '20');

    const resp = await fetch(url.toString(), { headers: HEADERS });

    if (!resp.ok) {
      console.warn(
        `[eastmoney-news] 栏目 ${columnId} 请求失败: ${resp.status}`,
      );
      return [];
    }

    const json = (await resp.json()) as EastmoneyNewsResponse;
    const list = json?.data?.list;

    if (!Array.isArray(list)) return [];

    return list.map((item) => ({
      title: item.title,
      source: 'eastmoney' as const,
      sourceUrl: item.art_url,
      publishedAt: item.art_showtime
        ? new Date(item.art_showtime).toISOString()
        : new Date().toISOString(),
    }));
  };

  // 并行请求所有栏目
  const results = await Promise.allSettled(
    COLUMNS.map((col) => fetchColumn(col.id)),
  );

  for (const result of results) {
    if (result.status === 'fulfilled') {
      allItems.push(...result.value);
    }
  }

  console.log(`[eastmoney-news] 获取到 ${allItems.length} 条新闻`);
  return allItems;
}
