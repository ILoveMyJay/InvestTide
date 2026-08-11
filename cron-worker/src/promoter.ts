import type { ScoredNewsItem } from './types';

export interface EventItemRecord {
  id: string;
  title: string;
  time: string;
  date: string;
  category: 'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma';
  impact: 'positive' | 'negative' | 'neutral';
  score: number;
  summary: string;
  transmissionLogic: string;
  relatedStocks: string[];
  source: string;
  sourceLevel: 'L1' | 'L2';
  sourceUrl?: string;
  linkVerified: number;
  benefitedSectors: string[];
}

export interface CalendarItemRecord {
  id: string;
  date: string;
  time: string;
  event: string;
  country: string;
  importance: string;
  forecast?: string;
  previous?: string;
}

const PROMOTER_KEYWORDS = [/并购/, /重组/, /政策/, /美联储/, /FOMC/i, /利率决议/];
const CALENDAR_KEYWORDS = [/美联储/, /FOMC/i, /议息/, /PCE/i, /CPI/i, /非农/, /财报/, /IPO/i, /申购/, /决议/];

/** 判断新闻是否达到提升为重大事件的门槛 */
export function isPromotedEvent(item: ScoredNewsItem): boolean {
  if (item.relevanceScore >= 80) return true;
  const text = `${item.title} ${item.content ?? ''}`;
  return PROMOTER_KEYWORDS.some((kw) => kw.test(text));
}

/** 判断新闻是否包含日历相关时间点或宏观事件 */
export function isCalendarEvent(item: ScoredNewsItem): boolean {
  const text = `${item.title} ${item.content ?? ''}`;
  return CALENDAR_KEYWORDS.some((kw) => kw.test(text));
}

/** 解析并格式化日期时间 */
function parseDateTime(publishedAt: string): { date: string; time: string; fullTime: string } {
  let d = new Date(publishedAt);
  if (isNaN(d.getTime())) {
    d = new Date();
  }
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');

  const dateStr = `${year}-${month}-${day}`;
  const timeStr = `${hours}:${minutes}`;
  const fullTimeStr = `${dateStr} ${timeStr}`;

  return { date: dateStr, time: timeStr, fullTime: fullTimeStr };
}

/** 将 Raw/Scored 数据源名称映射为中文友好名称 */
function mapSourceDisplayName(source: string): string {
  switch (source) {
    case 'eastmoney':
      return '东方财富';
    case 'wallstreetcn':
      return '华尔街见闻';
    case 'cnbc':
      return 'CNBC';
    case 'marketwatch':
      return 'MarketWatch';
    default:
      return source;
  }
}

/** 智能推导传导逻辑 */
function generateTransmissionLogic(text: string, category: string): string {
  if (/并购|重组|收购/i.test(text)) {
    return '跨界或同行并购重组，驱动行业集中度提升及优质资产估值重构逻辑。';
  }
  if (/美联储|FOMC|降息|加息|利率/i.test(text)) {
    return '美联储货币政策与宏观流动性预期传导，影响全球资产无风险折现率及跨国资金流向。';
  }
  if (/光伏|倡议|反内卷|低价/i.test(text)) {
    return '行业协会与龙头企业倡议出清落后产能，终结恶性低价竞争，推动龙头盈利修复。';
  }
  if (/AI|算力|CapEx|服务器|芯片/i.test(text)) {
    return '科技巨头及行业龙头加大 CapEx 基础设施投入，直接提振上游算力与硬件供应链需求。';
  }
  if (/增持|爆仓|城堡|游资|大宗交易/i.test(text)) {
    return '市场主力资金、知名游资及机构大宗交易动向，对相关板块流动性与短期交易情绪形成显著催化。';
  }

  switch (category) {
    case 'ma':
      return '并购重组与股权变动引发市场转型预期，催化短期估值溢价与板块联动效应。';
    case 'fomc':
      return '宏观经济数据与货币政策预期变动，引导长端国债收益率与全球风险偏好。';
    case 'policy':
      return '国家及地方产业监管政策引导，推动供给侧结构优化及行业龙头集中。';
    case 'liquidity':
      return '资金面与市场流动性变化，驱动高贝塔及权重股票的短期价格重估。';
    case 'capex':
      return '企业资本开支与技术创新迭代，带动中下游产业链协同发展与盈利改善。';
    default:
      return '宏观与行业消息面传导，对市场短期交易情绪与相关板块形成催化。';
  }
}

/** 智能提取或匹配关联股票代码 */
function extractRelatedStocks(text: string, category: string): string[] {
  const stockRegex = /([0-9]{6}\.(?:SS|SZ|SH)|[A-Z]{2,5})/gi;
  const matches = text.match(stockRegex);
  if (matches && matches.length > 0) {
    const valid = matches.filter((s) => {
      if (s.includes('.')) return true;
      const commonWords = ['PCE', 'CPI', 'FOMC', 'FED', 'IPO', 'USD', 'CST', 'UTC', 'API', 'GPU', 'CPO', 'AI', 'ECB', 'LPR'];
      return !commonWords.includes(s);
    });
    if (valid.length > 0) {
      return Array.from(new Set(valid)).slice(0, 4);
    }
  }

  if (category === 'ma') return ['300506.SZ', '603221.SS'];
  if (category === 'fomc') return ['QQQ', 'SPY', 'US10Y'];
  if (category === 'liquidity') return ['603986.SS', 'GS'];
  if (category === 'capex') return ['NVDA', 'MSFT', 'GOOGL'];
  return ['000001.SS', 'IXIC'];
}

/** 智能推导受益板块 */
function extractBenefitedSectors(text: string, category: string): string[] {
  const sectors: string[] = [];
  if (/AI|算力|GPU|服务器|数据中心|推理/i.test(text)) sectors.push('AI算力基础设施', 'GPU服务器');
  if (/存储|芯片|半导体|Flash|DRAM|SSD/i.test(text)) sectors.push('半导体存储', '芯片国产替代');
  if (/光伏|多晶硅|硅料|新能源/i.test(text)) sectors.push('光伏硅料', '新能源产业链');
  if (/美联储|降息|FOMC|利率|沃什/i.test(text)) sectors.push('美联储降息概念', '高估值科技股');
  if (/并购|重组|收购|退市/i.test(text)) sectors.push('并购重组概念', '跨界转型');
  if (/机器人|宇树|伺服|减速器/i.test(text)) sectors.push('人形机器人', 'AI+制造');
  if (/通胀|PCE|CPI|就业/i.test(text)) sectors.push('核心通胀受益', '美债资产');

  if (sectors.length === 0) {
    if (category === 'ma') sectors.push('并购重组概念', '产业链整合');
    else if (category === 'fomc') sectors.push('全球宏观资产', '科技成长');
    else if (category === 'capex') sectors.push('AI基础设施', '云计算');
    else if (category === 'liquidity') sectors.push('主力资金做多', '核心资产');
    else sectors.push('产业政策受益', '龙头企稳');
  }

  return Array.from(new Set(sectors)).slice(0, 3);
}

/** 推导国家/地区 tag */
function inferCountry(text: string, source: string): string {
  const combined = text + ' ' + source;
  if (/美联储|FOMC|美国|BEA|FRED|CNBC|MarketWatch|PCE|CPI|英伟达|美股|沃什/i.test(combined)) {
    if (/美股/i.test(combined)) return '美股';
    return '美国';
  }
  if (/中国|A股|通威|兆易|名家汇|宇树|深交所|上交所|东方财富|财联社/i.test(combined)) {
    if (/A股|申购|IPO/i.test(combined)) return 'A股';
    return '中国';
  }
  return '全球';
}

/** 将 ScoredNewsItem 转换为结构化 EventItemRecord */
export function transformToEventItem(item: ScoredNewsItem): EventItemRecord {
  const text = `${item.title} ${item.content ?? ''}`;
  const { date, fullTime } = parseDateTime(item.publishedAt);

  let category: 'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma';
  if (item.category === 'ma' || /并购|重组|收购/i.test(text)) {
    category = 'ma';
  } else if (item.category === 'policy' || /政策|监管|禁令|倡议|规章/i.test(text)) {
    category = 'policy';
  } else if (item.category === 'macro' || /美联储|FOMC|利率|降息|加息|沃什|PCE|CPI/i.test(text)) {
    category = 'fomc';
  } else if (/增持|减持|爆仓|资金|大宗交易|做多|做空|流动性/i.test(text)) {
    category = 'liquidity';
  } else if (item.category === 'earnings' || item.category === 'tech' || /CapEx|算力|芯片|半导体|API|GPU|AI|服务器/i.test(text)) {
    category = 'capex';
  } else {
    category = 'policy';
  }

  const score = item.relevanceScore >= 90 ? 5 : item.relevanceScore >= 80 ? 4 : 3;
  const summary = item.content && item.content.trim() ? item.content.trim() : item.title;
  const transmissionLogic = generateTransmissionLogic(text, category);
  const relatedStocks = extractRelatedStocks(text, category);
  const benefitedSectors = extractBenefitedSectors(text, category);

  const isL1 = item.source === 'wallstreetcn' || /公告|官网|FRED|BEA|美联储|交易所|深交所|上交所|官方/i.test(text + item.source);
  const sourceLevel: 'L1' | 'L2' = isL1 ? 'L1' : 'L2';
  const displaySource = mapSourceDisplayName(item.source);

  return {
    id: `evt-auto-${item.id}`,
    title: item.title,
    time: fullTime,
    date,
    category,
    impact: item.impact,
    score,
    summary,
    transmissionLogic,
    relatedStocks,
    source: displaySource,
    sourceLevel,
    sourceUrl: item.sourceUrl,
    linkVerified: item.sourceUrl ? 1 : 0,
    benefitedSectors,
  };
}

/** 将 ScoredNewsItem 转换为结构化 CalendarItemRecord */
export function transformToCalendarItem(item: ScoredNewsItem): CalendarItemRecord {
  const text = `${item.title} ${item.content ?? ''}`;
  const { date, time } = parseDateTime(item.publishedAt);
  const displayTime = time === '00:00' ? '全天' : time;
  const country = inferCountry(text, item.source);

  return {
    id: `cal-auto-${item.id}`,
    date,
    time: displayTime,
    event: item.title,
    country,
    importance: 'high',
  };
}

/**
 * 批量将提升后的重大事件写入 D1 数据库中的 events 与 calendar_events 表，
 * 并同步将 auto_events 表中的 is_promoted 标记更新为 1。
 */
export async function writePromotedEvents(
  db: D1Database,
  items: ScoredNewsItem[],
): Promise<{ eventsAdded: number; calendarAdded: number }> {
  if (!db || items.length === 0) {
    return { eventsAdded: 0, calendarAdded: 0 };
  }

  const promotedItems = items.filter(isPromotedEvent);
  if (promotedItems.length === 0) {
    return { eventsAdded: 0, calendarAdded: 0 };
  }

  let eventsAdded = 0;
  let calendarAdded = 0;

  try {
    const stmts: D1PreparedStatement[] = [];

    // 1. 更新 auto_events 的 is_promoted = 1
    const updateAutoStmt = db.prepare(`UPDATE auto_events SET is_promoted = 1 WHERE id = ?`);
    for (const item of promotedItems) {
      stmts.push(updateAutoStmt.bind(item.id));
    }

    // 2. 插入 events 表
    const insertEventStmt = db.prepare(
      `INSERT OR IGNORE INTO events
       (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
    );

    for (const item of promotedItems) {
      const evt = transformToEventItem(item);
      stmts.push(
        insertEventStmt.bind(
          evt.id,
          evt.title,
          evt.time,
          evt.date,
          evt.category,
          evt.impact,
          evt.score,
          evt.summary,
          evt.transmissionLogic,
          JSON.stringify(evt.relatedStocks),
          evt.source,
          evt.sourceLevel,
          evt.sourceUrl ?? null,
          evt.linkVerified,
          JSON.stringify(evt.benefitedSectors),
        ),
      );
      eventsAdded++;
    }

    // 3. 插入 calendar_events 表（如果包含日历维度）
    const insertCalStmt = db.prepare(
      `INSERT OR IGNORE INTO calendar_events
       (id, date, time, event, country, importance, forecast, previous, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    );

    for (const item of promotedItems) {
      if (isCalendarEvent(item)) {
        const cal = transformToCalendarItem(item);
        stmts.push(
          insertCalStmt.bind(
            cal.id,
            cal.date,
            cal.time,
            cal.event,
            cal.country,
            cal.importance,
            cal.forecast ?? null,
            cal.previous ?? null,
          ),
        );
        calendarAdded++;
      }
    }

    // D1 batch 执行，分批 Batch 防止超过 limit
    const CHUNK_SIZE = 50;
    for (let i = 0; i < stmts.length; i += CHUNK_SIZE) {
      const chunk = stmts.slice(i, i + CHUNK_SIZE);
      await db.batch(chunk);
    }

    console.log(`[promoter] 提升并成功入库: ${eventsAdded} 条重大事件, ${calendarAdded} 条日历事件`);
  } catch (err) {
    console.error('[promoter] writePromotedEvents 异常:', err);
  }

  return { eventsAdded, calendarAdded };
}
