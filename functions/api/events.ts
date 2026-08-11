// Cloudflare Pages Function: /api/events
// 全球宏观、科技重大事件、四大巨头 CapEx、PCE 通胀与跨界并购(M&A)收购事件接口
// 支持 D1 持久化 CRUD，GET 无需登录，POST/PUT/DELETE 需要认证

// ─── 类型定义 ───────────────────────────────────────────────

export interface EventItem {
  id: string;
  title: string;
  time: string;
  date: string;
  category: 'capex' | 'fomc' | 'policy' | 'liquidity' | 'ma';
  impact: 'positive' | 'negative' | 'neutral';
  score: number; // 1-5
  summary: string;
  transmissionLogic: string;
  relatedStocks?: string[];
  source?: string;
  sourceLevel?: 'L1' | 'L2';
  sourceUrl?: string;
  linkVerified?: number; // 0 = 未验证或链接有误, 1 = 已验证可用
  benefitedSectors?: string[];
}

export interface AnnualCapExItem {
  company: string;
  symbol: string;
  capex_2024: number;  // 亿美元
  capex_2025: number;
  capex_2026e: number;
  capex_2027e: number;
  guidance_2026: string;
  forecast_2027: string;
  accountingNote: string;
}

export interface PceDataPoint {
  month: string;
  corePceYoY: number;
  target: number;
}

export interface FedWatchData {
  meetingDate: string;
  cut25bp: number;
  cut50bp: number;
  holdRate: number;
  comment: string;
}

interface CalendarItem {
  id: string;
  date: string;
  time: string;
  event: string;
  country: string;
  importance?: string;
  forecast?: string;
  previous?: string;
}

interface Env {
  DB?: any;
}

// ─── 静态参考数据（季度更新，不入库） ───────────────────────

// 四大科技巨头 2024-2027E 权威年度总 CapEx 数据 (单位: 亿美元)
const annualCapExData: AnnualCapExItem[] = [
  {
    company: '微软 (Microsoft)',
    symbol: 'MSFT',
    capex_2024: 550,
    capex_2025: 1100,
    capex_2026e: 1750,
    capex_2027e: 2000,
    guidance_2026: '$1750 亿美元 (日历年指引)',
    forecast_2027: '27财年Q1预计超$500亿 (年化>$2000亿)',
    accountingNote: '因数据中心与办公楼折旧年限从15年延长至25年会计政策变更，账面数字调整，实际投资计划与投资节奏未变。'
  },
  {
    company: '谷歌 (Alphabet)',
    symbol: 'GOOGL',
    capex_2024: 520,
    capex_2025: 1250,
    capex_2026e: 2000,
    capex_2027e: 3125,
    guidance_2026: '$1950 亿 - $2050 亿美元 (上调)',
    forecast_2027: '$3000 亿 - $3250 亿美元 (美银/德银预测)',
    accountingNote: '7月下旬由$1800-1900亿大幅上调，主因加快数据中心产能交付以满足算力云需求。'
  },
  {
    company: 'Meta (Facebook)',
    symbol: 'META',
    capex_2024: 380,
    capex_2025: 850,
    capex_2026e: 1375,
    capex_2027e: 1905,
    guidance_2026: '$1300 亿 - $1450 亿美元 (上调)',
    forecast_2027: '$1810 亿 - $2000 亿美元 (富国/小摩预测)',
    accountingNote: '指引区间收窄上调，主要用于扩大AI基础设施建设与开源 Llama 大模型研发。'
  },
  {
    company: '亚马逊 (Amazon)',
    symbol: 'AMZN',
    capex_2024: 620,
    capex_2025: 1400,
    capex_2026e: 2200,
    capex_2027e: 2350,
    guidance_2026: '$2200 亿美元 (同比增长超50%)',
    forecast_2027: '> $2090 亿+ 亿美元 (机构预测)',
    accountingNote: '预期从$2000亿上调至$2200亿，创历史新高，主要投向AWS AI服务器及数据中心电网。'
  }
];

// 美国近 12 个月 Core PCE 核心通胀月度走势数据
const pceData: PceDataPoint[] = [
  { month: '25-07', corePceYoY: 2.9, target: 2.0 },
  { month: '25-08', corePceYoY: 2.8, target: 2.0 },
  { month: '25-09', corePceYoY: 2.8, target: 2.0 },
  { month: '25-10', corePceYoY: 2.7, target: 2.0 },
  { month: '25-11', corePceYoY: 2.7, target: 2.0 },
  { month: '25-12', corePceYoY: 2.7, target: 2.0 },
  { month: '26-01', corePceYoY: 2.6, target: 2.0 },
  { month: '26-02', corePceYoY: 2.6, target: 2.0 },
  { month: '26-03', corePceYoY: 2.6, target: 2.0 },
  { month: '26-04', corePceYoY: 2.5, target: 2.0 },
  { month: '26-05', corePceYoY: 2.6, target: 2.0 },
  { month: '26-06', corePceYoY: 2.6, target: 2.0 },
];

// CME FedWatch 9月17日 FOMC 降息概率
const fedWatchData: FedWatchData = {
  meetingDate: '2026-09-17',
  cut25bp: 78.5,
  cut50bp: 11.5,
  holdRate: 10.0,
  comment: 'CME 利率期货显示，市场押注 9 月美联储开启降息的概率高达 90%，降息 25 个基点为绝对主流。'
};

// ─── 种子数据（首次使用时自动写入 D1） ─────────────────────

const SEED_EVENTS: EventItem[] = [
  {
    id: 'evt-013',
    title: 'DeepSeek宣布近期整体上调API定价，预计涨幅较大',
    time: '2026-08-06 20:00',
    date: '2026-08-06',
    category: 'capex',
    impact: 'neutral',
    score: 4,
    summary: 'DeepSeek通过开发者后台公告，计划近期整体上调API服务定价，预计涨幅较大。此前已于6月底引入峰谷定价机制，此次为基础定价体系重大调整，反映大模型推理算力成本高企与行业回归理性定价。',
    transmissionLogic: 'AI推理成本上升利好算力基础设施（GPU/服务器/数据中心）产业链，同时加速企业端模型选型分化与私有化部署需求。',
    relatedStocks: ['NVDA', '688256.SS', '603019.SS'],
    benefitedSectors: ['AI算力基础设施', 'GPU服务器', '大模型私有部署'],
    source: 'DeepSeek 开发者公告',
    sourceLevel: 'L1',
    sourceUrl: 'https://platform.deepseek.com/',
    linkVerified: 1
  },
  {
    id: 'evt-012',
    title: '光伏八巨头签署反内卷《倡议书》：所有产品不得低于成本价销售',
    time: '2026-08-06 21:00',
    date: '2026-08-06',
    category: 'policy',
    impact: 'positive',
    score: 5,
    summary: '通威股份、协鑫科技、大全能源等国内八大多晶硅企业在上海联合签署《倡议书》，承诺所有光伏产品销售价格不得低于成本价。此举发生在市场监管总局价格合规指导后，旨在终结恶性低价竞争、推动落后产能出清。',
    transmissionLogic: '光伏硅料价格见底信号明确，龙头企业盈利修复预期升温。利好通威、协鑫等头部硅料企业，利空依赖低价竞争的二三线产能。',
    relatedStocks: ['600438.SS', '002459.SZ', '688303.SS'],
    benefitedSectors: ['多晶硅/硅料', '光伏一体化龙头', '新能源产业链'],
    source: '财联社 / 中国光伏行业协会',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.cls.cn/telegraph',
    linkVerified: 0
  },
  {
    id: 'evt-011',
    title: '名家汇拟收购至誉科技26%股权，破产重整后跨界半导体存储',
    time: '2026-08-06 18:30',
    date: '2026-08-06',
    category: 'ma',
    impact: 'positive',
    score: 4,
    summary: '名家汇(300506)公告拟以现金收购至誉科技(工业级固态存储解决方案服务商)不超过26.19%股份，总对价约2.63亿元。公司此前刚完成破产重整，此举被视为摘帽后"转型第一枪"，继爱丽家居、恒尚节能后又一传统企业跨界存储赛道。',
    transmissionLogic: '延续"传统主业+跨界存储/算力"的市场炒作主线，但需注意破产重整企业的整合风险与标的业绩兑现能力。',
    relatedStocks: ['300506.SZ'],
    benefitedSectors: ['固态存储', '工业存储解决方案', '跨界并购概念'],
    source: '深交所公告 / 财联社',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.szse.cn/',
    linkVerified: 0
  },
  {
    id: 'evt-010',
    title: '宇树科技IPO定价150.8元，DeepSeek、腾讯战略配售，8月10日申购',
    time: '2026-08-06 17:00',
    date: '2026-08-06',
    category: 'capex',
    impact: 'positive',
    score: 5,
    summary: '人形机器人龙头宇树科技(688836)确定发行价150.80元/股，上市后总市值约610亿元。DeepSeek获配1.41亿元(锁定36个月)、腾讯旗下上海启善投资入围战略配售名单，全国社保基金等国家队资金同步参与。',
    transmissionLogic: 'AI+机器人赛道获顶级资本与国家队背书，验证人形机器人从概念走向商业化的里程碑，利好机器人产业链上下游。',
    relatedStocks: ['688836.SS', '002747.SZ', '603728.SS'],
    benefitedSectors: ['人形机器人', 'AI+制造', '伺服电机/减速器/传感器'],
    source: '上交所发行公告',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.sse.com.cn/',
    linkVerified: 0
  },
  {
    id: 'evt-009',
    title: '兆易创新获葛卫东大幅增持，知名游资二季度加码存储芯片龙头',
    time: '2026-08-06 08:30',
    date: '2026-08-06',
    category: 'liquidity',
    impact: 'positive',
    score: 4,
    summary: '兆易创新(603986)公告显示，知名投资人葛卫东及关联人王萍二季度大幅增持，王萍增持约103万股。葛卫东位列第四大股东(1644万股)，王萍位列第六大股东(860万股)，合计增持市值超4亿元。',
    transmissionLogic: '顶级游资重仓加码NOR Flash/DRAM存储芯片国产替代龙头，释放对半导体存储周期见底回升的强烈信号。',
    relatedStocks: ['603986.SS', '688981.SS'],
    benefitedSectors: ['存储芯片', 'NOR Flash', '半导体国产替代'],
    source: '兆易创新公告 / 东方财富',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.eastmoney.com/',
    linkVerified: 0
  },
  {
    id: 'evt-007',
    title: '爱丽家居拟现金收购欧康诺77%股权跨界存储测试，拉出9连板后停牌核查',
    time: '2026-08-03 09:00',
    date: '2026-08-03',
    category: 'ma',
    impact: 'positive',
    score: 5,
    summary: '7月20日晚爱丽家居公告拟收购欧康诺(主营SSD/DDR存储测试设备)不低于77.08%股权。主业PVC地板跨界半导体存储测试，股价连续斩获9个涨停板，因严重异常波动于8月3日停牌核查。',
    transmissionLogic: '传统主业面临亏损，跨界转型算力/存储硬件资产引爆估值重构逻辑，短期激发资金高频逼空性封板。',
    relatedStocks: ['603221.SS'],
    benefitedSectors: ['存储测试', '半导体封测设备', '跨界重组/M&A'],
    source: '财联社 / 上交所公告',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.sse.com.cn/',
    linkVerified: 0
  },
  {
    id: 'evt-008',
    title: '恒尚节能拟收购金胜电子100%股权，传统幕墙跨界切入存储模组赛道',
    time: '2026-07-25 18:00',
    date: '2026-07-25',
    category: 'ma',
    impact: 'positive',
    score: 4,
    summary: '恒尚节能披露重组预案，拟收购深圳金胜电子(主营固态硬盘及内存条存储模组)100%股权。建筑幕墙企业跨界算力/存储供应链，预案公布后连续斩获多个涨停板。',
    transmissionLogic: '并购资产提升算力概念溢价，短期引发散户与短线游资追捧；长期需关注标的资产业绩兑现与整合风险。',
    relatedStocks: ['603137.SS'],
    benefitedSectors: ['存储模组', '固态硬盘/SSD', '跨界并购概念'],
    source: '财联社 7x24 电报',
    sourceLevel: 'L2',
    // 指向电报首页, 非具体文章
    sourceUrl: 'https://www.cls.cn/telegraph',
    linkVerified: 0
  },
  {
    id: 'evt-001',
    title: '微软最新财报超预期，Azure云与AI收入大增，强劲CapEx扫除市场怀疑',
    time: '2026-07-31 08:30',
    date: '2026-07-31',
    category: 'capex',
    impact: 'positive',
    score: 5,
    summary: '微软公布最新财报，Azure及云服务营收同比大增，AI服务贡献显著。管理层明确表态基础设施投入预期未变，投资不足风险远大于过度的风险，下季度CapEx继续增长。',
    transmissionLogic: '验证AI商业盈利闭环，直接扫除市场对AI资本支出回报率疑虑，提振全球科技股与半导体/光模块产业链估值。',
    relatedStocks: ['NVDA', 'MSFT', '300308', '603083'],
    benefitedSectors: ['AI光模块/CPO', '服务器散热', 'GPU代工', '云基础设施'],
    source: '华尔街见闻 / 微软IR',
    sourceLevel: 'L2',
    sourceUrl: 'https://www.microsoft.com/en-us/investor',
    linkVerified: 1
  },
  {
    id: 'evt-002',
    title: '美联储宣布维持基准利率不变，主席沃什表示将依据最新数据审慎决策',
    time: '2026-07-31 02:00',
    date: '2026-07-31',
    category: 'fomc',
    impact: 'positive',
    score: 5,
    summary: '新任美联储主席凯文·沃什（Kevin Warsh）主持7月FOMC会议，宣布维持利率不变。沃什指出通胀与就业风险趋于平衡，摒弃了盲目前瞻指引，转向纯数据驱动，降息窗口已具备条件。',
    transmissionLogic: '全球金融资产折现率（无风险利率）见顶回落，长久期高成长科技股估值修复，美元指数走弱促使资金流向新兴市场。',
    relatedStocks: ['QQQ', 'SPY', '000001.SS', 'IXIC'],
    benefitedSectors: ['高估值科技', '新兴市场股市', '黄金/大宗', '房企/高杠杆资产'],
    source: 'FED 美联储官网',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm',
    linkVerified: 1
  },
  {
    id: 'evt-003',
    title: '韩国监管层拟重启卖空禁令、缩小30%涨跌停板限制以紧急救市',
    time: '2026-07-30 16:45',
    date: '2026-07-30',
    category: 'policy',
    impact: 'positive',
    score: 4,
    summary: '针对7月中旬以来韩股剧烈震荡及熔断频繁，韩国监管层测试了恢复卖空禁令及缩小30%涨跌停限制的技术可行性，旨在平抑散户恐慌。',
    transmissionLogic: '短期减少空头卖压并引发逼空平仓效应；长期可能削弱流动性并影响纳入MSCI发达市场指数进度。',
    relatedStocks: ['005930.KS', '000660.KS'],
    benefitedSectors: ['韩国存储芯片', '散户重仓股', '高贝塔增长股'],
    source: '华尔街见闻 / 韩国交易所',
    sourceLevel: 'L1',
    sourceUrl: 'https://wallstreetcn.com/articles/3778321',
    linkVerified: 1
  },
  {
    id: 'evt-004',
    title: '城堡投资（Citadel）通过大宗交易接盘爆仓明星对冲基金"态势感知"',
    time: '2026-07-30 10:15',
    date: '2026-07-30',
    category: 'liquidity',
    impact: 'positive',
    score: 4,
    summary: '高杠杆押注AI的明星基金"态势感知"（Situational Awareness）遭遇追加保证金连环爆仓危机。对冲基金巨头城堡投资（Citadel）通过史诗级大宗交易接盘其百亿持仓，场外平息抛盘黑洞。',
    transmissionLogic: '拆除二级市场流动性挤兑炸弹，强制卖家离场，化解连环爆仓尾部风险，此前受重挫的AI概念股大幅反弹。',
    relatedStocks: ['GS', 'MS', 'NVDA'],
    benefitedSectors: ['AI硬件/算力概念', '投行/大宗交易商', '大盘蓝筹'],
    source: '华尔街见闻 / 彭博社',
    sourceLevel: 'L2',
    // 指向快讯首页, 非具体文章
    sourceUrl: 'https://wallstreetcn.com/live/global',
    linkVerified: 0
  },
  {
    id: 'evt-006',
    title: '美国6月核心PCE物价指数同比上涨2.6%，符合降息预期',
    time: '2026-07-28 20:30',
    date: '2026-07-28',
    category: 'fomc',
    impact: 'positive',
    score: 3,
    summary: '美国商务部数据显示，6月核心PCE继续放缓，巩固了市场对美联储货币紧缩终结的判断。',
    transmissionLogic: '通胀降温降低了硬着陆风险，软着陆预期升温带动全球风险偏好回暖。',
    relatedStocks: ['US10Y', 'DXY'],
    benefitedSectors: ['美债公募基金', '消费电子', '黄金'],
    source: '美国商务部 (BEA) 官方发布',
    sourceLevel: 'L1',
    sourceUrl: 'https://www.bea.gov/news/releases',
    linkVerified: 1
  }
];

const SEED_CALENDAR: CalendarItem[] = [
  { id: 'cal-7', date: '2026-08-10', time: '全天', event: '宇树科技 (688836) IPO 网上/网下申购日 (发行价150.80元)', country: 'A股', importance: 'high' },
  { id: 'cal-6', date: '2026-08-08', time: '20:30', event: '美国7月核心PCE物价指数 (FED关键通胀锚)', country: '美国', importance: 'high', forecast: '2.5%', previous: '2.6%' },
  { id: 'cal-3', date: '2026-08-13', time: '20:30', event: '美国7月核心CPI同比/环比数据', country: '美国', importance: 'high', forecast: '3.0%', previous: '3.3%' },
  { id: 'cal-4', date: '2026-08-27', time: '美股盘后', event: '英伟达 (NVIDIA) Q2财报公布', country: '美股', importance: 'high', forecast: '营收预期300亿美金+', previous: '260亿美金' },
  { id: 'cal-5', date: '2026-09-17', time: '02:00', event: '美联储9月FOMC利率决议（沃什首降观察窗口）', country: '美国', importance: 'high' }
];

// ─── 辅助函数 ───────────────────────────────────────────────

/** D1 行 → camelCase EventItem */
function rowToEvent(row: any): EventItem {
  return {
    id: row.id,
    title: row.title,
    time: row.time,
    date: row.date,
    category: row.category,
    impact: row.impact,
    score: row.score,
    summary: row.summary,
    transmissionLogic: row.transmission_logic,
    relatedStocks: parseJsonField(row.related_stocks),
    source: row.source ?? undefined,
    sourceLevel: row.source_level ?? undefined,
    sourceUrl: row.source_url ?? undefined,
    linkVerified: row.link_verified ?? 0,
    benefitedSectors: parseJsonField(row.benefited_sectors),
  };
}

/** D1 行 → camelCase CalendarItem */
function rowToCalendar(row: any): CalendarItem {
  const item: CalendarItem = {
    id: row.id,
    date: row.date,
    time: row.time,
    event: row.event,
    country: row.country,
    importance: row.importance ?? 'high',
  };
  if (row.forecast) item.forecast = row.forecast;
  if (row.previous) item.previous = row.previous;
  return item;
}

/** 安全解析 JSON 字符串字段，失败时返回空数组 */
function parseJsonField(value: any): string[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== 'string') return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** 将事件种子数据写入 D1 */
async function seedEvents(DB: any): Promise<void> {
  const stmts = SEED_EVENTS.map(e =>
    DB.prepare(
      `INSERT OR IGNORE INTO events (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      e.id, e.title, e.time, e.date, e.category, e.impact, e.score,
      e.summary, e.transmissionLogic,
      JSON.stringify(e.relatedStocks ?? []),
      e.source ?? null, e.sourceLevel ?? null, e.sourceUrl ?? null,
      e.linkVerified ?? 0,
      JSON.stringify(e.benefitedSectors ?? [])
    )
  );
  await DB.batch(stmts);
}

/** 将日历种子数据写入 D1 */
async function seedCalendar(DB: any): Promise<void> {
  const stmts = SEED_CALENDAR.map(c =>
    DB.prepare(
      `INSERT OR IGNORE INTO calendar_events (id, date, time, event, country, importance, forecast, previous)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(c.id, c.date, c.time, c.event, c.country, c.importance ?? 'high', c.forecast ?? null, c.previous ?? null)
  );
  await DB.batch(stmts);
}

/** 构建标准 GET 响应体 */
function buildGetResponse(events: EventItem[], calendar: CalendarItem[]) {
  return {
    success: true,
    updatedAt: new Date().toISOString(),
    liveStatus: 'ONLINE_7X24',
    events,
    annualCapExData,
    pceData,
    fedWatchData,
    calendar,
  };
}

/** 认证检查，未登录返回 401 Response，已登录返回 null */
function requireAuth(context: any): Response | null {
  if (!context.data?.userId) {
    return Response.json({ error: '未登录，请先登录管理员账号' }, { status: 401 });
  }
  return null;
}

// ─── 主处理函数（支持 GET / POST / PUT / DELETE） ───────────

export const onRequest: PagesFunction<Env> = async (context) => {
  const method = context.request.method;
  const url = new URL(context.request.url);
  const { DB } = context.env;

  try {
    // ═══════════════════ GET ═══════════════════
    if (method === 'GET') {
      // 如果没有 D1 绑定（本地开发），直接返回种子数据
      if (!DB) {
        return Response.json(buildGetResponse(SEED_EVENTS, SEED_CALENDAR), {
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15' }
        });
      }

      // 从 D1 读取事件（独立检查 events 表）
      let { results: eventRows } = await DB.prepare(
        'SELECT * FROM events ORDER BY date DESC, time DESC'
      ).all();

      if (!eventRows || eventRows.length === 0) {
        await seedEvents(DB);
        const res = await DB.prepare('SELECT * FROM events ORDER BY date DESC, time DESC').all();
        eventRows = res.results;
      }

      // 从 D1 读取日历（独立检查 calendar_events 表）
      let { results: calendarRows } = await DB.prepare(
        'SELECT * FROM calendar_events ORDER BY date ASC, time ASC'
      ).all();

      if (!calendarRows || calendarRows.length === 0) {
        await seedCalendar(DB);
        const res = await DB.prepare('SELECT * FROM calendar_events ORDER BY date ASC, time ASC').all();
        calendarRows = res.results;
      }

      const events = (eventRows || []).map(rowToEvent);
      const calendar = (calendarRows || []).map(rowToCalendar);

      return Response.json(buildGetResponse(events, calendar), {
        headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=15' }
      });
    }

    // ═══════════════════ POST ═══════════════════
    if (method === 'POST') {
      const authErr = requireAuth(context);
      if (authErr) return authErr;

      if (!DB) return Response.json({ success: true, message: 'D1 not bound, operated in fallback' });

      const action = url.searchParams.get('action');

      // --- 添加日历事件 ---
      if (action === 'add-calendar') {
        const body: any = await context.request.json();
        const id = `cal-${Date.now()}`;
        await DB.prepare(
          `INSERT INTO calendar_events (id, date, time, event, country, importance, forecast, previous)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          id, body.date, body.time, body.event, body.country,
          body.importance ?? 'high', body.forecast ?? null, body.previous ?? null
        ).run();
        return Response.json({ success: true, id }, { status: 201 });
      }

      // --- 添加重大事件 ---
      const body: any = await context.request.json();
      const id = `evt-${Date.now()}`;
      await DB.prepare(
        `INSERT INTO events (id, title, time, date, category, impact, score, summary, transmission_logic, related_stocks, source, source_level, source_url, link_verified, benefited_sectors)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        id, body.title, body.time, body.date, body.category, body.impact, body.score,
        body.summary, body.transmissionLogic,
        JSON.stringify(body.relatedStocks ?? []),
        body.source ?? null, body.sourceLevel ?? null, body.sourceUrl ?? null,
        body.linkVerified ?? 0,
        JSON.stringify(body.benefitedSectors ?? [])
      ).run();
      return Response.json({ success: true, id }, { status: 201 });
    }

    // ═══════════════════ PUT ═══════════════════
    if (method === 'PUT') {
      const authErr = requireAuth(context);
      if (authErr) return authErr;

      if (!DB) return Response.json({ success: true, message: 'D1 not bound, operated in fallback' });

      const id = url.searchParams.get('id');
      if (!id) return Response.json({ error: 'Missing id parameter' }, { status: 400 });

      const body: any = await context.request.json();

      // 构建动态 SET 子句（仅更新提供了的字段）
      const fieldMap: Record<string, string> = {
        title: 'title',
        time: 'time',
        date: 'date',
        category: 'category',
        impact: 'impact',
        score: 'score',
        summary: 'summary',
        transmissionLogic: 'transmission_logic',
        relatedStocks: 'related_stocks',
        source: 'source',
        sourceLevel: 'source_level',
        sourceUrl: 'source_url',
        linkVerified: 'link_verified',
        benefitedSectors: 'benefited_sectors',
      };

      const setClauses: string[] = [];
      const values: any[] = [];

      for (const [jsKey, dbCol] of Object.entries(fieldMap)) {
        if (body[jsKey] !== undefined) {
          setClauses.push(`${dbCol} = ?`);
          if (jsKey === 'relatedStocks' || jsKey === 'benefitedSectors') {
            values.push(JSON.stringify(body[jsKey]));
          } else {
            values.push(body[jsKey]);
          }
        }
      }

      if (setClauses.length === 0) {
        return Response.json({ error: 'No fields to update' }, { status: 400 });
      }

      // 追加 updated_at
      setClauses.push(`updated_at = datetime('now')`);
      values.push(id);

      await DB.prepare(
        `UPDATE events SET ${setClauses.join(', ')} WHERE id = ?`
      ).bind(...values).run();

      return Response.json({ success: true });
    }

    // ═══════════════════ DELETE ═══════════════════
    if (method === 'DELETE') {
      const authErr = requireAuth(context);
      if (authErr) return authErr;

      if (!DB) return Response.json({ success: true, message: 'D1 not bound, operated in fallback' });

      const action = url.searchParams.get('action');
      const id = url.searchParams.get('id');

      if (!id) return Response.json({ error: 'Missing id parameter' }, { status: 400 });

      // --- 删除日历事件 ---
      if (action === 'delete-calendar') {
        await DB.prepare('DELETE FROM calendar_events WHERE id = ?').bind(id).run();
        return Response.json({ success: true });
      }

      // --- 删除重大事件 ---
      await DB.prepare('DELETE FROM events WHERE id = ?').bind(id).run();
      return Response.json({ success: true });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (error: any) {
    return Response.json(
      { success: false, error: error.message || 'Database operation failed' },
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
