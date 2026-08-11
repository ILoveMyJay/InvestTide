/** 原始新闻条目，从各数据源采集后统一格式 */
export interface RawNewsItem {
  title: string;
  content?: string;
  source: 'eastmoney' | 'wallstreetcn' | 'cnbc' | 'marketwatch';
  sourceUrl?: string;
  publishedAt: string; // ISO datetime
}

/** 评分后的新闻条目，附带分类、情感和关键词 */
export interface ScoredNewsItem extends RawNewsItem {
  id: string;
  category: 'tech' | 'macro' | 'policy' | 'earnings' | 'ma' | 'general';
  relevanceScore: number; // 0-100
  impact: 'positive' | 'negative' | 'neutral';
  keywords: string[];
}

/** 期货持仓数据（中金所会员排名） */
export interface FuturesPosition {
  tradeDate: string;
  contractCode: string; // 'IF2609', 'IC2609', 'IH2609', 'IM2609'
  memberName: string;
  longVolume: number;
  shortVolume: number;
  netPosition: number;
  longChange: number;
  shortChange: number;
}

/** 美股财报数据 */
export interface EarningsData {
  symbol: string;
  companyName: string;
  reportDate?: string;
  fiscalQuarter?: string;
  epsEstimate?: number;
  epsActual?: number;
  revenueEstimate?: number;
  revenueActual?: number;
  guidance?: string;
  status: 'upcoming' | 'reported' | 'beat' | 'miss';
}

/** 宏观经济指标 */
export interface MacroIndicator {
  indicatorType: 'fedwatch' | 'pce' | 'cpi' | 'gdp' | 'unemployment';
  dataJson: any;
  period: string;
}

/** Worker 环境绑定 */
export interface Env {
  DB: D1Database;
  FRED_API_KEY: string;
}
