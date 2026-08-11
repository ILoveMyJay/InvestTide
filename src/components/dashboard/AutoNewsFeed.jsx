import React, { useState, useEffect } from 'react';
import {
  Newspaper, ExternalLink, RefreshCw, Filter,
  ArrowUpRight, ArrowDownRight, Minus, Tag, Clock
} from 'lucide-react';
import { fetchDashboardData } from '../../services/api';

const CATEGORY_TABS = [
  { id: 'all', label: '全部' },
  { id: 'tech', label: '科技' },
  { id: 'macro', label: '宏观' },
  { id: 'policy', label: '政策' },
  { id: 'earnings', label: '财报' },
  { id: 'ma', label: '并购' },
];

const MIN_SCORE_OPTIONS = [
  { value: 0, label: '全部分数' },
  { value: 30, label: '≥30' },
  { value: 50, label: '≥50' },
  { value: 80, label: '≥80' },
];

const SOURCE_LABELS = {
  EM: { label: '东方财富', className: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
  WS: { label: '华尔街', className: 'bg-blue-500/15 text-blue-500 border-blue-500/30' },
  CNBC: { label: 'CNBC', className: 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' },
  MW: { label: 'MarketWatch', className: 'bg-purple-500/15 text-purple-500 border-purple-500/30' },
};

function getScoreBadge(score) {
  if (score >= 80) return 'bg-stock-up/15 text-stock-up border-stock-up/30';
  if (score >= 50) return 'bg-blue-500/15 text-blue-500 border-blue-500/30';
  return 'bg-secondary text-muted-foreground border-border';
}

function getImpactIcon(impact) {
  switch (impact) {
    case 'positive':
      return { icon: <ArrowUpRight className="w-3 h-3" />, className: 'text-stock-up' };
    case 'negative':
      return { icon: <ArrowDownRight className="w-3 h-3" />, className: 'text-stock-down' };
    default:
      return { icon: <Minus className="w-3 h-3" />, className: 'text-muted-foreground' };
  }
}

function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  if (diffHr < 24) return `${diffHr}小时前`;
  return `${diffDay}天前`;
}

export function AutoNewsFeed() {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [minScore, setMinScore] = useState(0);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('auto-news');
      if (res && res.success && Array.isArray(res.data)) {
        setNews(res.data);
      } else if (Array.isArray(res)) {
        setNews(res);
      } else {
        setNews([]);
      }
    } catch (err) {
      console.error('Failed to load news data', err);
      setError('加载新闻数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const filteredNews = news.filter((item) => {
    if (activeCategory !== 'all' && item.category !== activeCategory) return false;
    if (item.score < minScore) return false;
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <Newspaper className="w-4.5 h-4.5" />
          </div>
          <h2 className="text-lg font-bold text-foreground">📰 智能新闻流</h2>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-secondary text-xs font-medium text-muted-foreground transition-all"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          {loading ? '加载中...' : '刷新'}
        </button>
      </div>

      {/* Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-card border border-border p-3">
        {/* Category Filter */}
        <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
          <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
                activeCategory === tab.id
                  ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
                  : 'bg-secondary text-muted-foreground hover:bg-secondary/80 hover:text-foreground border border-border'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Score Filter */}
        <div className="flex items-center space-x-2">
          <span className="text-xs text-muted-foreground shrink-0">相关度:</span>
          <select
            value={minScore}
            onChange={(e) => setMinScore(Number(e.target.value))}
            className="px-2.5 py-1.5 rounded-xl bg-secondary/60 border border-border text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
          >
            {MIN_SCORE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {/* Loading */}
      {loading && news.length === 0 && (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在加载新闻...</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="flex items-center justify-center py-8 rounded-xl bg-card border border-border">
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      )}

      {/* Empty */}
      {!loading && filteredNews.length === 0 && !error && (
        <div className="flex items-center justify-center py-8 rounded-xl bg-card border border-border">
          <p className="text-sm text-muted-foreground">
            {news.length === 0 ? '暂无新闻数据' : '没有匹配的新闻'}
          </p>
        </div>
      )}

      {/* News Feed */}
      {filteredNews.length > 0 && (
        <div className="rounded-2xl bg-card border border-border divide-y divide-border/60 overflow-hidden max-h-[600px] overflow-y-auto">
          {filteredNews.map((item, index) => {
            const scoreBadge = getScoreBadge(item.score);
            const impactCfg = getImpactIcon(item.impact);
            const sourceCfg = SOURCE_LABELS[item.sourceCode] || {
              label: item.source || item.sourceCode || '未知',
              className: 'bg-secondary text-muted-foreground border-border',
            };

            return (
              <div
                key={item.id || index}
                className="p-4 hover:bg-secondary/30 transition-colors group"
              >
                <div className="flex items-start gap-3">
                  {/* Score Badge */}
                  <div className="shrink-0 pt-0.5">
                    <span className={`inline-flex items-center justify-center w-9 h-9 rounded-lg text-xs font-numeric font-bold border ${scoreBadge}`}>
                      {item.score}
                    </span>
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    {/* Meta Row */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {/* Source */}
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sourceCfg.className}`}>
                        {sourceCfg.label}
                      </span>

                      {/* Category */}
                      {item.category && (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-primary/10 text-primary border border-primary/20">
                          {item.category}
                        </span>
                      )}

                      {/* Impact */}
                      <span className={`inline-flex items-center ${impactCfg.className}`}>
                        {impactCfg.icon}
                      </span>

                      {/* Time */}
                      <span className="inline-flex items-center text-[10px] text-muted-foreground ml-auto">
                        <Clock className="w-2.5 h-2.5 mr-0.5" />
                        {formatTimeAgo(item.publishedAt)}
                      </span>
                    </div>

                    {/* Title */}
                    {item.sourceUrl ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-snug"
                      >
                        {item.title}
                        <ExternalLink className="w-3 h-3 ml-1 inline-block opacity-0 group-hover:opacity-70 transition-opacity" />
                      </a>
                    ) : (
                      <p className="text-sm font-semibold text-foreground leading-snug">
                        {item.title}
                      </p>
                    )}

                    {/* Keywords */}
                    {item.keywords && item.keywords.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 pt-0.5">
                        <Tag className="w-2.5 h-2.5 text-muted-foreground" />
                        {item.keywords.map((kw, i) => (
                          <span
                            key={i}
                            className="px-1.5 py-0.5 rounded text-[9px] font-medium bg-secondary text-muted-foreground border border-border/60"
                          >
                            {kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
