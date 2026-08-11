import type { RawNewsItem } from '../types';

const API_URL = 'https://api-one-wscn.awtmt.com/apiv1/content/lives';

const HEADERS: HeadersInit = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  Referer: 'https://wallstreetcn.com/',
  Accept: 'application/json',
};

interface WallstreetcnResponse {
  data?: {
    items?: Array<{
      title?: string;
      content?: string;
      content_text?: string;
      display_time?: number;
      id?: string | number;
    }>;
  };
}

/**
 * 从华尔街见闻获取全球快讯
 *
 * 抓取 /apiv1/content/lives 实时快讯流
 * channel=global, limit=30
 */
export async function fetchWallstreetcnNews(): Promise<RawNewsItem[]> {
  const url = new URL(API_URL);
  url.searchParams.set('channel', 'global');
  url.searchParams.set('client', 'pc');
  url.searchParams.set('limit', '30');

  const resp = await fetch(url.toString(), { headers: HEADERS });

  if (!resp.ok) {
    console.warn(`[wallstreetcn] 请求失败: ${resp.status}`);
    return [];
  }

  const json = (await resp.json()) as WallstreetcnResponse;
  const items = json?.data?.items;

  if (!Array.isArray(items)) {
    console.warn('[wallstreetcn] 响应格式异常');
    return [];
  }

  const newsItems: RawNewsItem[] = [];

  for (const item of items) {
    // 华尔街见闻的快讯可能没有 title，使用 content_text 前 80 字符作为标题
    const title = item.title || (item.content_text?.slice(0, 80) ?? '');
    if (!title) continue;

    // 提取纯文本内容（content 可能包含 HTML）
    const content = item.content_text || item.content || '';

    newsItems.push({
      title,
      content,
      source: 'wallstreetcn' as const,
      sourceUrl: item.id
        ? `https://wallstreetcn.com/live/${item.id}`
        : undefined,
      publishedAt: item.display_time
        ? new Date(item.display_time * 1000).toISOString()
        : new Date().toISOString(),
    });
  }

  console.log(`[wallstreetcn] 获取到 ${newsItems.length} 条快讯`);
  return newsItems;
}
