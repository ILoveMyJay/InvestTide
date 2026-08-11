import { RawNewsItem } from '../types';

/**
 * 清理 HTML 标签与 XML 转义字符
 */
function sanitizeText(text: string): string {
  if (!text) return '';
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/**
 * 使用正则表达式解析 RSS XML 文本（Worker 环境无 DOMParser）
 */
function parseRssItems(xml: string): Array<{ title: string; link: string; pubDate: string; description: string }> {
  const items: Array<{ title: string; link: string; pubDate: string; description: string }> = [];
  const itemRegex = /<item[^>]*>([\s\S]*?)<\/item>/gi;
  let match: RegExpExecArray | null;

  while ((match = itemRegex.exec(xml)) !== null) {
    const itemXml = match[1];
    const titleMatch = itemXml.match(/<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/i);
    const linkMatch = itemXml.match(/<link>([\s\S]*?)<\/link>/i);
    const pubDateMatch = itemXml.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
    const descMatch = itemXml.match(/<description>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/description>/i);

    const title = sanitizeText(titleMatch?.[1] || '');
    const link = (linkMatch?.[1] || '').trim();
    const pubDate = (pubDateMatch?.[1] || '').trim();
    const description = sanitizeText(descMatch?.[1] || '');

    if (title) {
      items.push({ title, link, pubDate, description });
    }
  }

  return items;
}

/**
 * 格式化日期文本为 ISO 字符串
 */
function parseDateToISO(dateStr: string): string {
  if (!dateStr) return new Date().toISOString();
  const d = new Date(dateStr);
  return isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
}

/**
 * 抓取 MarketWatch Top Stories RSS 新闻列表
 * @returns 格式化后的 RawNewsItem 数组（最多 20 条）
 */
export async function fetchMarketWatchNews(): Promise<RawNewsItem[]> {
  const url = 'https://feeds.content.dowjones.io/public/rss/mw_topstories';

  console.log('[MarketWatch] 开始抓取 MarketWatch RSS 新闻...');

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Accept': 'application/rss+xml, application/xml, text/xml, */*',
      },
    });

    if (!response.ok) {
      console.warn(`[MarketWatch] 请求失败 [${response.status}]: ${url}`);
      return [];
    }

    const xmlText = await response.text();
    const items = parseRssItems(xmlText);

    // 根据链接和标题去重
    const seen = new Set<string>();
    const newsItems: RawNewsItem[] = [];

    for (const item of items) {
      const key = item.link || item.title;
      if (!seen.has(key)) {
        seen.add(key);
        newsItems.push({
          title: item.title,
          content: item.description || undefined,
          source: 'marketwatch',
          sourceUrl: item.link || undefined,
          publishedAt: parseDateToISO(item.pubDate),
        });
      }
    }

    console.log(`[MarketWatch] 抓取完成，解析到 ${newsItems.length} 条新闻 (保留前20条)`);
    return newsItems.slice(0, 20);
  } catch (error) {
    console.error('[MarketWatch] fetchMarketWatchNews 发生未捕获异常:', error);
    return [];
  }
}
