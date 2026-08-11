import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  Newspaper, ExternalLink, RefreshCw, Filter,
  ArrowUpRight, ArrowDownRight, Minus, Clock, Zap,
  Radio, ChevronDown, AlertCircle
} from 'lucide-react';

const CATEGORY_TABS = [
  { id: 'all', label: '全部快讯' },
  { id: 'global', label: '全球' },
  { id: 'a-stock', label: 'A股' },
];

const SOURCE_STYLES = {
  wallstreetcn: { label: '华尔街见闻', bg: 'bg-blue-500/15 text-blue-500 border-blue-500/30' },
  eastmoney: { label: '东方财富', bg: 'bg-amber-500/15 text-amber-500 border-amber-500/30' },
};

function formatTimeAgo(isoTime) {
  if (!isoTime) return '';
  const now = Date.now();
  const then = new Date(isoTime).getTime();
  const diffMs = now - then;
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHr = Math.floor(diffMin / 60);

  if (diffSec < 30) return '刚刚';
  if (diffSec < 60) return `${diffSec}秒前`;
  if (diffMin < 60) return `${diffMin}分钟前`;
  if (diffHr < 24) return `${diffHr}小时前`;
  return `${Math.floor(diffHr / 24)}天前`;
}

function getImportanceBadge(importance) {
  if (importance >= 4) return 'bg-stock-up/15 text-stock-up border-stock-up/30';
  if (importance >= 2) return 'bg-blue-500/15 text-blue-500 border-blue-500/30';
  return 'bg-secondary text-muted-foreground border-border';
}

export function LiveFlashFeed() {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeCategory, setActiveCategory] = useState('all');
  const [sources, setSources] = useState({});
  const [lastUpdated, setLastUpdated] = useState(null);
  const [newCount, setNewCount] = useState(0);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const prevIdsRef = useRef(new Set());
  const intervalRef = useRef(null);

  const loadData = useCallback(async (isAuto = false) => {
    if (!isAuto) setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/flash-news');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();

      if (json.success && Array.isArray(json.data)) {
        // 计算新增快讯数量
        const currentIds = new Set(json.data.map(item => item.id));
        if (prevIdsRef.current.size > 0) {
          const newItems = json.data.filter(item => !prevIdsRef.current.has(item.id));
          if (newItems.length > 0) {
            setNewCount(newItems.length);
            // 3 秒后清除新消息提示
            setTimeout(() => setNewCount(0), 3000);
          }
        }
        prevIdsRef.current = currentIds;

        setNews(json.data);
        setSources(json.sources || {});
        setLastUpdated(json.updatedAt);
      } else {
        if (!isAuto) setError('数据格式异常');
      }
    } catch (err) {
      console.error('Failed to load flash news', err);
      if (!isAuto) setError('加载实时快讯失败，请检查网络连接');
    } finally {
      setLoading(false);
    }
  }, []);

  // 初始加载
  useEffect(() => {
    loadData(false);
  }, [loadData]);

  // 自动轮询 60 秒
  useEffect(() => {
    if (autoRefresh) {
      intervalRef.current = setInterval(() => {
        loadData(true);
      }, 60000);
    }
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh, loadData]);

  // 分类筛选
  const filteredNews = activeCategory === 'all'
    ? news
    : news.filter(item => item.category === activeCategory);

  const displayNews = showAll ? filteredNews : filteredNews.slice(0, 30);

  // 数据源状态指示器
  const wsStatus = sources.wallstreetcn;
  const emStatus = sources.eastmoney;

  return (
    <div className="space-y-4">
      {/* 头部 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <Radio className="w-4.5 h-4.5" />
          </div>
          <h2 className="text-lg font-bold text-foreground">7×24 实时快讯</h2>

          {/* 实时状态标识 */}
          {autoRefresh && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 animate-pulse">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1" />
              实时更新中
            </span>
          )}

          {/* 新消息提示 */}
          {newCount > 0 && (
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-primary/15 text-primary border border-primary/30 animate-bounce">
              +{newCount} 条新快讯
            </span>
          )}
        </div>

        <div className="flex items-center space-x-2">
          {/* 数据源状态 */}
          <div className="flex items-center space-x-1.5 text-[10px]">
            <span className={`px-1.5 py-0.5 rounded font-bold border ${
              wsStatus?.status === 'ok' ? 'bg-blue-500/10 text-blue-500 border-blue-500/30' : 'bg-red-500/10 text-red-400 border-red-500/30'
            }`}>
              华尔街 {wsStatus?.count || 0}
            </span>
            <span className={`px-1.5 py-0.5 rounded font-bold border ${
              emStatus?.status === 'ok' ? 'bg-amber-500/10 text-amber-500 border-amber-500/30' : 'bg-red-500/10 text-red-400 border-red-500/30'
            }`}>
              东财 {emStatus?.count || 0}
            </span>
          </div>

          {/* 自动刷新开关 */}
          <button
            onClick={() => setAutoRefresh(!autoRefresh)}
            className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold transition-all border ${
              autoRefresh
                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30'
                : 'bg-secondary text-muted-foreground border-border'
            }`}
          >
            {autoRefresh ? '自动刷新 ON' : '自动刷新 OFF'}
          </button>

          {/* 手动刷新 */}
          <button
            onClick={() => loadData(false)}
            disabled={loading}
            className="flex items-center px-3 py-1.5 rounded-xl bg-card border border-border hover:bg-secondary text-xs font-medium text-muted-foreground transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
            {loading ? '加载中...' : '刷新'}
          </button>
        </div>
      </div>

      {/* 最后更新时间 */}
      {lastUpdated && (
        <div className="text-[10px] text-muted-foreground flex items-center">
          <Clock className="w-3 h-3 mr-1" />
          最后更新: {new Date(lastUpdated).toLocaleString('zh-CN')}
          &nbsp;·&nbsp;每 60 秒自动拉取华尔街见闻 + 东方财富双源快讯
        </div>
      )}

      {/* 分类筛选 */}
      <div className="flex items-center space-x-1.5 overflow-x-auto pb-1">
        <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
        {CATEGORY_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveCategory(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 ${
              activeCategory === tab.id
                ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
                : 'bg-card text-muted-foreground hover:bg-secondary hover:text-foreground border border-border'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 加载状态 */}
      {loading && news.length === 0 && (
        <div className="flex items-center justify-center py-16">
          <div className="flex flex-col items-center space-y-3">
            <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在连接华尔街见闻 + 东方财富实时快讯源...</p>
          </div>
        </div>
      )}

      {/* 错误提示 */}
      {error && !loading && (
        <div className="flex items-center justify-center py-8 rounded-xl bg-card border border-border">
          <div className="flex items-center space-x-2 text-sm text-muted-foreground">
            <AlertCircle className="w-4 h-4 text-amber-500" />
            <span>{error}</span>
            <button
              onClick={() => loadData(false)}
              className="ml-2 px-3 py-1 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors"
            >
              重试
            </button>
          </div>
        </div>
      )}

      {/* 空状态 */}
      {!loading && filteredNews.length === 0 && !error && (
        <div className="flex items-center justify-center py-8 rounded-xl bg-card border border-border">
          <p className="text-sm text-muted-foreground">
            {news.length === 0 ? '暂无实时快讯数据' : '当前分类下没有匹配的快讯'}
          </p>
        </div>
      )}

      {/* 实时快讯时间轴 */}
      {displayNews.length > 0 && (
        <div className="rounded-2xl bg-card border border-border overflow-hidden">
          <div className="divide-y divide-border/40 max-h-[700px] overflow-y-auto">
            {displayNews.map((item, index) => {
              const sourceCfg = SOURCE_STYLES[item.source] || { label: item.sourceLabel, bg: 'bg-secondary text-muted-foreground border-border' };
              const importanceBadge = getImportanceBadge(item.importance);
              const isNew = newCount > 0 && index < newCount;

              return (
                <div
                  key={item.id}
                  className={`px-4 py-3.5 hover:bg-secondary/30 transition-all duration-300 group ${
                    isNew ? 'bg-primary/5 border-l-2 border-l-primary' : ''
                  }`}
                >
                  <div className="flex items-start gap-3">
                    {/* 时间戳列 */}
                    <div className="shrink-0 w-16 pt-0.5 text-right">
                      <span className="text-[11px] font-mono font-semibold text-muted-foreground">
                        {item.timeDisplay}
                      </span>
                      <div className="text-[9px] text-muted-foreground/60 mt-0.5">
                        {formatTimeAgo(item.time)}
                      </div>
                    </div>

                    {/* 时间线分隔点 */}
                    <div className="shrink-0 flex flex-col items-center pt-1.5">
                      <div className={`w-2 h-2 rounded-full ${
                        item.importance >= 4 ? 'bg-stock-up' :
                        item.importance >= 2 ? 'bg-primary' :
                        'bg-muted-foreground/40'
                      }`} />
                      {index < displayNews.length - 1 && (
                        <div className="w-px flex-1 bg-border/40 mt-1" />
                      )}
                    </div>

                    {/* 内容列 */}
                    <div className="flex-1 min-w-0 space-y-1.5">
                      {/* 元信息行 */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${sourceCfg.bg}`}>
                          {sourceCfg.label}
                        </span>
                        {item.importance >= 3 && (
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${importanceBadge}`}>
                            ★{item.importance}
                          </span>
                        )}
                        {isNew && (
                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-primary/15 text-primary border border-primary/30">
                            NEW
                          </span>
                        )}
                      </div>

                      {/* 标题/内容 */}
                      {item.sourceUrl ? (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block text-sm font-medium text-foreground group-hover:text-primary transition-colors leading-relaxed"
                        >
                          {item.title || item.content}
                          <ExternalLink className="w-3 h-3 ml-1 inline-block opacity-0 group-hover:opacity-70 transition-opacity" />
                        </a>
                      ) : (
                        <p className="text-sm font-medium text-foreground leading-relaxed">
                          {item.title || item.content}
                        </p>
                      )}

                      {/* 关联标的 */}
                      {item.symbols && item.symbols.length > 0 && (
                        <div className="flex items-center gap-1 pt-0.5">
                          {item.symbols.slice(0, 5).map((sym, i) => (
                            <span
                              key={i}
                              className="px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold bg-secondary/80 text-foreground border border-border/60"
                            >
                              {sym}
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

          {/* 加载更多 */}
          {!showAll && filteredNews.length > 30 && (
            <button
              onClick={() => setShowAll(true)}
              className="w-full py-3 text-center text-xs font-semibold text-primary hover:bg-secondary/50 transition-colors border-t border-border/40 flex items-center justify-center"
            >
              <ChevronDown className="w-4 h-4 mr-1" />
              查看全部 {filteredNews.length} 条快讯
            </button>
          )}
        </div>
      )}
    </div>
  );
}
