import type { ScoredNewsItem } from './types';

/**
 * 将标题拆分为 2-char bigram 集合
 * 同时处理中文字符和英文单词
 */
function getBigrams(text: string): Set<string> {
  const normalized = text.toLowerCase().trim();
  const bigrams = new Set<string>();

  for (let i = 0; i < normalized.length - 1; i++) {
    bigrams.add(normalized.slice(i, i + 2));
  }

  return bigrams;
}

/**
 * 计算两个集合的 Jaccard 系数
 * J(A,B) = |A ∩ B| / |A ∪ B|
 */
function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 && b.size === 0) return 1;

  let intersection = 0;
  for (const item of a) {
    if (b.has(item)) intersection++;
  }

  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * 对新闻列表做标题去重，对比 D1 中最近 24 小时已有的标题
 *
 * 去重规则：
 * - 取 auto_events 表近 24h 的标题
 * - 对每条新闻，用 bigram Jaccard 系数与同源同日的已有标题对比
 * - 相似度 > 0.6 则认为重复，跳过
 */
export async function deduplicateAgainstDb(
  db: D1Database,
  items: ScoredNewsItem[],
): Promise<ScoredNewsItem[]> {
  if (!db || items.length === 0) return items;

  try {
    // 查询最近 24 小时的已有标题和来源
    const { results: existingRows } = await db
      .prepare(
        `SELECT title, source, DATE(created_at) as event_date
         FROM auto_events
         WHERE created_at > datetime('now', '-24 hours')`,
      )
      .all<{ title: string; source: string; event_date: string }>();

    if (!existingRows || existingRows.length === 0) return items;

  // 预计算已有标题的 bigram，按 "source|date" 分组
  const existingBigramsByKey = new Map<string, Set<string>[]>();
  for (const row of existingRows) {
    const key = `${row.source}|${row.event_date}`;
    const bigrams = getBigrams(row.title);

    if (!existingBigramsByKey.has(key)) {
      existingBigramsByKey.set(key, []);
    }
    existingBigramsByKey.get(key)!.push(bigrams);
  }

  const todayDate = new Date().toISOString().slice(0, 10);
  const deduplicated: ScoredNewsItem[] = [];

  for (const item of items) {
    const itemBigrams = getBigrams(item.title);
    const lookupKey = `${item.source}|${todayDate}`;
    const existingBigrams = existingBigramsByKey.get(lookupKey);

    let isDuplicate = false;

    if (existingBigrams) {
      for (const existing of existingBigrams) {
        if (jaccardSimilarity(itemBigrams, existing) > 0.6) {
          isDuplicate = true;
          break;
        }
      }
    }

    if (!isDuplicate) {
      deduplicated.push(item);

      // 将新条目也加入去重池，避免当前批次内的重复
      if (!existingBigramsByKey.has(lookupKey)) {
        existingBigramsByKey.set(lookupKey, []);
      }
      existingBigramsByKey.get(lookupKey)!.push(itemBigrams);
    }
  }

  return deduplicated;
  } catch (err) {
    console.warn('[dedup] Deduplication against DB failed:', err);
    return items;
  }
}
