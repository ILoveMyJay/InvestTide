import type { RawNewsItem, ScoredNewsItem } from './types';

// ============================================================
// 关键词分级评分表
// T1: 核心标的 & 央行政策
// T2: AI/半导体主题 & 并购/政策
// T3: 宏观数据 & 硬件供应链
// T4: 泛市场
// ============================================================

interface KeywordRule {
  pattern: RegExp;
  score: number;
  category: ScoredNewsItem['category'];
}

const KEYWORD_RULES: KeywordRule[] = [
  // ── T1 核心标的 (+40) ──
  { pattern: /\bNVDA\b/i, score: 40, category: 'tech' },
  { pattern: /英伟达/,    score: 40, category: 'tech' },
  { pattern: /\bNVIDIA\b/i, score: 40, category: 'tech' },
  { pattern: /\bAMD\b/i,  score: 40, category: 'tech' },
  { pattern: /\bIntel\b/i, score: 40, category: 'tech' },
  { pattern: /英特尔/,    score: 40, category: 'tech' },
  { pattern: /\bWDC\b/i,  score: 40, category: 'tech' },
  { pattern: /闪迪/,      score: 40, category: 'tech' },
  { pattern: /西部数据/,   score: 40, category: 'tech' },
  { pattern: /\bMSFT\b/i, score: 40, category: 'tech' },
  { pattern: /微软/,      score: 40, category: 'tech' },
  { pattern: /\bGOOGL\b/i, score: 40, category: 'tech' },
  { pattern: /谷歌/,      score: 40, category: 'tech' },
  { pattern: /\bMETA\b/,  score: 40, category: 'tech' },
  { pattern: /\bAMZN\b/i, score: 40, category: 'tech' },
  { pattern: /亚马逊/,    score: 40, category: 'tech' },

  // ── T1 央行政策 (+35) ──
  { pattern: /降息/,      score: 35, category: 'macro' },
  { pattern: /加息/,      score: 35, category: 'macro' },
  { pattern: /\bFOMC\b/i, score: 35, category: 'macro' },
  { pattern: /美联储/,    score: 35, category: 'macro' },
  { pattern: /\bFed\b/,   score: 35, category: 'macro' },
  { pattern: /利率决议/,   score: 35, category: 'macro' },

  // ── T1 财报 (+30) ──
  { pattern: /财报/,      score: 30, category: 'earnings' },
  { pattern: /业绩/,      score: 30, category: 'earnings' },
  { pattern: /营收超预期/, score: 30, category: 'earnings' },
  { pattern: /利润/,      score: 30, category: 'earnings' },
  { pattern: /\bEPS\b/i,  score: 30, category: 'earnings' },
  { pattern: /\bearnings\b/i, score: 30, category: 'earnings' },
  { pattern: /\bbeat\b/i, score: 30, category: 'earnings' },
  { pattern: /\bmiss\b/i, score: 30, category: 'earnings' },

  // ── T2 AI/半导体主题 (+25) ──
  { pattern: /\bAI\b/,    score: 25, category: 'tech' },
  { pattern: /人工智能/,   score: 25, category: 'tech' },
  { pattern: /\bGPU\b/i,  score: 25, category: 'tech' },
  { pattern: /算力/,      score: 25, category: 'tech' },
  { pattern: /大模型/,    score: 25, category: 'tech' },
  { pattern: /\bLLM\b/i,  score: 25, category: 'tech' },
  { pattern: /半导体/,    score: 25, category: 'tech' },
  { pattern: /芯片/,      score: 25, category: 'tech' },
  { pattern: /\bHBM\b/i,  score: 25, category: 'tech' },

  // ── T2 云计算/资本开支 (+20) ──
  { pattern: /\bCapEx\b/i, score: 20, category: 'tech' },
  { pattern: /资本开支/,   score: 20, category: 'tech' },
  { pattern: /数据中心/,   score: 20, category: 'tech' },
  { pattern: /云计算/,    score: 20, category: 'tech' },
  { pattern: /\bAzure\b/i, score: 20, category: 'tech' },
  { pattern: /\bAWS\b/i,  score: 20, category: 'tech' },

  // ── T2 并购/政策 (+20) ──
  { pattern: /并购/,      score: 20, category: 'ma' },
  { pattern: /收购/,      score: 20, category: 'ma' },
  { pattern: /重组/,      score: 20, category: 'ma' },
  { pattern: /\bM&A\b/i,  score: 20, category: 'ma' },
  { pattern: /出口管制/,   score: 20, category: 'policy' },
  { pattern: /制裁/,      score: 20, category: 'policy' },
  { pattern: /关税/,      score: 20, category: 'policy' },
  { pattern: /\btariff\b/i, score: 20, category: 'policy' },

  // ── T3 宏观数据 (+15) ──
  { pattern: /\bPCE\b/i,  score: 15, category: 'macro' },
  { pattern: /\bCPI\b/i,  score: 15, category: 'macro' },
  { pattern: /通胀/,      score: 15, category: 'macro' },
  { pattern: /\binflation\b/i, score: 15, category: 'macro' },
  { pattern: /就业/,      score: 15, category: 'macro' },
  { pattern: /非农/,      score: 15, category: 'macro' },
  { pattern: /\bGDP\b/i,  score: 15, category: 'macro' },

  // ── T3 硬件供应链 (+15) ──
  { pattern: /光模块/,    score: 15, category: 'tech' },
  { pattern: /\bCPO\b/i,  score: 15, category: 'tech' },
  { pattern: /服务器/,    score: 15, category: 'tech' },
  { pattern: /散热/,      score: 15, category: 'tech' },
  { pattern: /存储/,      score: 15, category: 'tech' },
  { pattern: /\bDRAM\b/i, score: 15, category: 'tech' },
  { pattern: /\bNAND\b/i, score: 15, category: 'tech' },
  { pattern: /\bSSD\b/i,  score: 15, category: 'tech' },

  // ── T3 外资/韩国 (+10) ──
  { pattern: /北向资金/,   score: 10, category: 'macro' },
  { pattern: /外资/,      score: 10, category: 'macro' },
  { pattern: /韩国/,      score: 10, category: 'tech' },
  { pattern: /\bKOSPI\b/i, score: 10, category: 'tech' },
  { pattern: /三星/,      score: 10, category: 'tech' },
  { pattern: /海力士/,    score: 10, category: 'tech' },

  // ── T4 泛市场 (+5) ──
  { pattern: /美股/,      score: 5, category: 'general' },
  { pattern: /科技股/,    score: 5, category: 'tech' },
  { pattern: /纳斯达克/,  score: 5, category: 'general' },
  { pattern: /标普/,      score: 5, category: 'general' },
  { pattern: /道琼斯/,    score: 5, category: 'general' },
];

// ── 情感倾向关键词 ──
const POSITIVE_PATTERNS = [
  /降息/, /超预期/, /\bbeat\b/i, /上涨/, /大涨/, /新高/, /突破/,
  /利好/, /增长/, /反弹/, /走强/, /超出预期/,
];
const NEGATIVE_PATTERNS = [
  /加息/, /\bmiss\b/i, /下跌/, /暴跌/, /重挫/, /崩盘/,
  /利空/, /下滑/, /衰退/, /recession/i, /制裁/, /出口管制/,
];

/**
 * 生成唯一事件 ID
 */
function generateEventId(): string {
  return `auto-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * 判断情感倾向
 */
function determineImpact(text: string): ScoredNewsItem['impact'] {
  let positiveHits = 0;
  let negativeHits = 0;

  for (const pat of POSITIVE_PATTERNS) {
    if (pat.test(text)) positiveHits++;
  }
  for (const pat of NEGATIVE_PATTERNS) {
    if (pat.test(text)) negativeHits++;
  }

  if (positiveHits > negativeHits) return 'positive';
  if (negativeHits > positiveHits) return 'negative';
  return 'neutral';
}

/**
 * 确定主分类：取命中次数最多的分类
 */
function determineCategory(
  categoryCounts: Map<ScoredNewsItem['category'], number>,
): ScoredNewsItem['category'] {
  let best: ScoredNewsItem['category'] = 'general';
  let bestCount = 0;

  for (const [cat, count] of categoryCounts) {
    if (count > bestCount) {
      bestCount = count;
      best = cat;
    }
  }
  return best;
}

/**
 * 对原始新闻列表进行关键词评分、分类和过滤
 *
 * - 匹配 title + content 中的关键词，累加得分（上限 100）
 * - 自动分类（tech/macro/policy/earnings/ma/general）
 * - 自动判断情感倾向（positive/negative/neutral）
 * - 仅返回得分 >= 30 的条目
 */
export function scoreAndFilter(items: RawNewsItem[]): ScoredNewsItem[] {
  const results: ScoredNewsItem[] = [];

  for (const item of items) {
    const text = `${item.title} ${item.content ?? ''}`;
    let totalScore = 0;
    const matchedKeywords: string[] = [];
    const categoryCounts = new Map<ScoredNewsItem['category'], number>();

    for (const rule of KEYWORD_RULES) {
      if (rule.pattern.test(text)) {
        totalScore += rule.score;

        // 提取匹配的关键词文本
        const match = text.match(rule.pattern);
        if (match) {
          matchedKeywords.push(match[0]);
        }

        // 统计各分类的命中次数
        categoryCounts.set(
          rule.category,
          (categoryCounts.get(rule.category) ?? 0) + 1,
        );
      }
    }

    // 得分上限 100
    const cappedScore = Math.min(totalScore, 100);

    // 仅保留高相关性条目
    if (cappedScore < 30) continue;

    results.push({
      ...item,
      id: generateEventId(),
      category: determineCategory(categoryCounts),
      relevanceScore: cappedScore,
      impact: determineImpact(text),
      keywords: [...new Set(matchedKeywords)], // 去重
    });
  }

  // 按相关性降序排列
  results.sort((a, b) => b.relevanceScore - a.relevanceScore);

  return results;
}
