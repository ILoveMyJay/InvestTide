import React, { useState, useEffect } from 'react';
import { 
  Globe, Cpu, Calendar, TrendingUp, Filter, RefreshCw, 
  Zap, ArrowUpRight, ArrowDownRight, Layers, ExternalLink, Flame,
  Plus, Pencil, Trash2, ShieldCheck, AlertTriangle, Check
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend, CartesianGrid } from 'recharts';
import { fetchMarketEvents, addEvent, updateEvent, deleteEvent } from '../services/api';
import { parseTicker } from '../utils/ticker';
import { useWatchlist } from '../hooks/useWatchlist';
import { PceTrackerPanel } from '../components/events/PceTrackerPanel';
import { FedWatchProbabilityPanel } from '../components/events/FedWatchProbabilityPanel';
import { KrxForeignFlowTracker } from '../components/events/KrxForeignFlowTracker';
import { EventFormModal } from '../components/events/EventFormModal';
import { EarningsTracker } from '../components/dashboard/EarningsTracker';
import { FuturesPositioning } from '../components/dashboard/FuturesPositioning';
import { MacroIndicators } from '../components/dashboard/MacroIndicators';
import { MainFundLeaderboard } from '../components/dashboard/MainFundLeaderboard';
import { LiveFlashFeed } from '../components/events/LiveFlashFeed';

const PAGE_TABS = [
  { id: 'events', label: '重大事件' },
  { id: 'news', label: '7×24 实时快讯' },
  { id: 'dashboard', label: '看板数据' },
];

export function Events() {
  const navigate = useNavigate();
  const { items: watchlistItems, addStock } = useWatchlist();
  const [data, setData] = useState({ events: [], annualCapExData: [], pceData: [], fedWatchData: null, calendar: [] });
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState(null);
  const [activeTab, setActiveTab] = useState('events');

  const loadEvents = async () => {
    setRefreshing(true);
    try {
      const res = await fetchMarketEvents();
      if (res && res.success) {
        setData(res);
        if (res.events && res.events.length > 0 && !selectedEvent) {
          setSelectedEvent(res.events[0]);
        }
      }
    } catch (err) {
      console.error('Failed to load events data', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadEvents();
  }, []);

  // CRUD handlers
  const handleAddEvent = () => {
    setEditingEvent(null);
    setIsFormOpen(true);
  };

  const handleEditEvent = (evt) => {
    setEditingEvent(evt);
    setIsFormOpen(true);
  };

  const handleDeleteEvent = async (evt) => {
    if (!confirm(`确认删除事件「${evt.title}」？此操作不可撤销。`)) return;
    try {
      await deleteEvent(evt.id);
      await loadEvents();
    } catch (err) {
      console.error('Failed to delete event', err);
    }
  };

  const handleSaveEvent = async (eventData) => {
    try {
      if (editingEvent) {
        await updateEvent(editingEvent.id, eventData);
      } else {
        await addEvent(eventData);
      }
      setIsFormOpen(false);
      setEditingEvent(null);
      await loadEvents();
    } catch (err) {
      console.error('Failed to save event', err);
    }
  };

  // 事件筛选
  const filteredEvents = activeCategory === 'all' 
    ? data.events 
    : data.events.filter(e => e.category === activeCategory);

  // 四大巨头 CapEx 年度柱状图对比数据转换 (单位: 亿美元)
  const capexChartData = (data.annualCapExData || []).map(item => ({
    name: item.company.split(' ')[0],
    '2024A': item.capex_2024,
    '2025A': item.capex_2025,
    '2026E(最新指引)': item.capex_2026e,
    '2027E(预测)': item.capex_2027e,
  }));

  const getImpactStyle = (impact) => {
    switch (impact) {
      case 'positive':
        return {
          bg: 'bg-stock-up/10 text-stock-up border-stock-up/30',
          label: '强利好',
          icon: <ArrowUpRight className="w-3.5 h-3.5 mr-1" />
        };
      case 'negative':
        return {
          bg: 'bg-stock-down/10 text-stock-down border-stock-down/30',
          label: '强利空',
          icon: <ArrowDownRight className="w-3.5 h-3.5 mr-1" />
        };
      default:
        return {
          bg: 'bg-primary/10 text-primary border-primary/30',
          label: '核心中性',
          icon: <Zap className="w-3.5 h-3.5 mr-1" />
        };
    }
  };

  const isLinkVerified = (evt) => evt.linkVerified === true || evt.linkVerified === 1;

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[600px]">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm font-medium text-muted-foreground">正在加载全球宏观与 CapEx 监控面板...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-8 pb-12">
      {/* 1. 头部 Title 与数据来源指示 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="flex items-center space-x-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
              <Globe className="w-5 h-5" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">全球宏观与科技重大事件</h1>

            {/* 数据库驱动标识 */}
            <div className="flex items-center space-x-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-bold">
              <Layers className="w-3 h-3" />
              <span>数据库驱动</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            追踪四大科技巨头千亿美元级 CapEx 资本支出、美国 PCE 核心通胀与美联储降息概率
          </p>
        </div>

        <div className="flex items-center space-x-3">
          {activeTab === 'events' && (
            <button
              onClick={handleAddEvent}
              className="flex items-center px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:bg-primary/90 transition-all duration-200 shadow-sm shadow-primary/25"
            >
              <Plus className="w-4 h-4 mr-2" />
              添加事件
            </button>
          )}
          <button
            onClick={loadEvents}
            disabled={refreshing}
            className="flex items-center px-4 py-2 rounded-xl bg-card border border-border hover:bg-secondary text-sm font-medium text-foreground transition-all duration-200 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin text-primary' : 'text-muted-foreground'}`} />
            {refreshing ? '刷新中...' : '手动刷新'}
          </button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex items-center space-x-1 border-b border-border">
        {PAGE_TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`relative px-5 py-2.5 text-sm font-semibold transition-all duration-200 ${
              activeTab === tab.id
                ? 'text-primary'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {tab.label}
            {/* Active indicator underline */}
            {activeTab === tab.id && (
              <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary rounded-full" />
            )}
          </button>
        ))}
      </div>

      {/* ===== Tab: 重大事件 (existing content) ===== */}
      {activeTab === 'events' && (
        <div className="space-y-8">
          {/* 2. 重磅核心宏观指标面板：【美国 Core PCE 月度通胀走势】+【CME 9月 FOMC 降息概率】 */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <PceTrackerPanel pceData={data.pceData} />
            <FedWatchProbabilityPanel fedWatchData={data.fedWatchData} />
          </div>

          {/* 3. 韩国股市 (KOSPI) 外资进出与 7 月暴跌深层归因面板 */}
          <KrxForeignFlowTracker />

          {/* 3. 重构板块: 四大科技巨头年度 CapEx 资本支出走势 (千亿美元级) */}
          <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-6">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-border/50 pb-4">
              <div className="flex items-center space-x-2">
                <Cpu className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-bold text-foreground">四大科技巨头年度 CapEx 资本支出趋势 (亿美元)</h2>
              </div>
              <div className="flex items-center space-x-2">
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                  2026年四大巨头合计近 8,000 亿美元
                </span>
                <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">
                  2027年AI基建预计冲刺 1 万亿美元
                </span>
              </div>
            </div>

            {/* 柱状图 */}
            <div className="h-72 w-full pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={capexChartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                  <XAxis dataKey="name" stroke="#888888" fontSize={12} tickLine={false} />
                  <YAxis stroke="#888888" fontSize={12} tickLine={false} unit="亿" />
                  <Tooltip 
                    contentStyle={{ backgroundColor: 'rgba(15, 23, 42, 0.9)', borderRadius: '12px', border: '1px solid rgba(255,255,255,0.15)', color: '#fff' }}
                    formatter={(val, name) => [`$${val} 亿美元`, name]}
                  />
                  <Legend wrapperStyle={{ paddingTop: '10px', fontSize: '12px' }} />
                  <Bar dataKey="2024A" name="2024年实际开支" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="2025A" name="2025年实际开支" fill="#38bdf8" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="2026E(最新指引)" name="2026年最新指引" fill="#6366f1" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="2027E(预测)" name="2027年机构预测" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* 四大巨头权威明细卡片 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
              {(data.annualCapExData || []).map((item) => {
                const isWatch = watchlistItems.some(w => w.symbol === item.symbol);
                return (
                  <div 
                    key={item.symbol} 
                    className="rounded-xl bg-secondary/50 p-4 border border-border/60 hover:border-primary/50 transition-all space-y-3 group cursor-pointer"
                    onClick={() => navigate(`/stock/${item.symbol}`)}
                  >
                    <div className="flex items-center justify-between border-b border-border/40 pb-2">
                      <span className="font-bold text-sm text-foreground group-hover:text-primary transition-colors">{item.company}</span>
                      <div className="flex items-center space-x-1.5" onClick={(e) => e.stopPropagation()}>
                        <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-primary/10 text-primary border border-primary/20">
                          ${item.symbol}
                        </span>
                        {!isWatch && (
                          <button
                            onClick={() => addStock({ symbol: item.symbol, name: item.company.split(' ')[0] })}
                            className="p-1 rounded bg-secondary hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors text-[10px]"
                            title="加入自选"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">2026年最新指引:</span>
                        <span className="font-bold text-emerald-400">{item.guidance_2026}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">2027年展望/预测:</span>
                        <span className="font-bold text-foreground">{item.forecast_2027}</span>
                      </div>
                    </div>

                    {item.accountingNote && (
                      <p className="text-[11px] text-muted-foreground/80 leading-relaxed bg-background/50 p-2 rounded-lg border border-border/40">
                        📌 <span className="font-semibold text-foreground">核心说明：</span>{item.accountingNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. 板块: 事件全景时间轴 */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center space-x-2">
                <Layers className="w-5 h-5 text-primary" />
                <h2 className="text-lg font-bold text-foreground">全球重大事件时间轴与权威溯源</h2>
              </div>

              {/* 分类 Filter */}
              <div className="flex items-center space-x-1.5 overflow-x-auto pb-1 sm:pb-0">
                {[
                  { id: 'all', label: '全部事件' },
                  { id: 'ma', label: '跨界并购/收购' },
                  { id: 'capex', label: '科技 CapEx' },
                  { id: 'fomc', label: '美联储/宏观' },
                  { id: 'policy', label: '政策救市' },
                  { id: 'liquidity', label: '资金/爆仓风险' },
                ].map((tab) => (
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
            </div>

            {/* 时间轴列表 */}
            <div className="space-y-4">
              {filteredEvents.map((evt) => {
                const impactStyle = getImpactStyle(evt.impact);
                const verified = isLinkVerified(evt);

                return (
                  <div
                    key={evt.id}
                    className="group relative rounded-2xl bg-card border border-border p-5 hover:border-primary/50 transition-all duration-200 shadow-sm hover:shadow-md"
                  >
                    {/* Admin action buttons */}
                    <div className="absolute top-3 right-3 flex items-center space-x-1 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                      <button
                        onClick={() => handleEditEvent(evt)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-primary hover:bg-primary/10 transition-colors"
                        title="编辑事件"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteEvent(evt)}
                        className="p-1.5 rounded-lg text-muted-foreground hover:text-red-500 hover:bg-red-500/10 transition-colors"
                        title="删除事件"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-2 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-medium text-muted-foreground">
                            {evt.time}
                          </span>
                          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${impactStyle.bg}`}>
                            {impactStyle.icon}
                            {impactStyle.label}
                          </span>

                          {evt.sourceLevel && (
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                              evt.sourceLevel === 'L1' 
                                ? 'bg-emerald-500/15 text-emerald-500 border-emerald-500/30' 
                                : 'bg-blue-500/15 text-blue-500 border-blue-500/30'
                            }`}>
                              {evt.sourceLevel === 'L1' ? 'L1 官方源' : 'L2 机构通讯社'}
                            </span>
                          )}

                          {/* Source with link verification badge */}
                          {evt.sourceUrl ? (
                            <span className="inline-flex items-center gap-1">
                              <a
                                href={evt.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-secondary text-primary hover:bg-primary/10 transition-colors"
                                title={verified ? '查看原始网页报道 (已验证链接)' : '此链接尚未验证，可能指向不相关内容'}
                              >
                                来源: {evt.source}
                                <ExternalLink className="w-2.5 h-2.5 ml-1" />
                              </a>
                              {verified ? (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30" title="链接已验证">
                                  <ShieldCheck className="w-2.5 h-2.5" />
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30" title="此链接尚未验证，可能指向不相关内容">
                                  <AlertTriangle className="w-2.5 h-2.5 mr-0.5" />
                                  未验证
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-secondary text-muted-foreground">
                              来源: {evt.source}
                            </span>
                          )}
                          <span className="text-xs font-bold text-amber-500 flex items-center">
                            ★ 影响等级 {evt.score}/5
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-foreground group-hover:text-primary transition-colors">
                          {(evt.sourceUrl && isLinkVerified(evt)) ? (
                            <a
                              href={evt.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:underline flex items-center inline-flex"
                            >
                              {evt.title}
                              <ExternalLink className="w-3.5 h-3.5 ml-1.5 opacity-70 shrink-0 text-primary" />
                            </a>
                          ) : (
                            evt.title
                          )}
                        </h3>

                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {evt.summary}
                        </p>

                        {/* 关联标的 Tag (支持点击直达个股 & 一键加自选) */}
                        {evt.relatedStocks && evt.relatedStocks.length > 0 && (
                          <div className="flex items-center flex-wrap gap-1.5 pt-1">
                            <span className="text-[11px] text-muted-foreground mr-1">关联标的:</span>
                            {evt.relatedStocks.map((stock) => {
                              const norm = parseTicker(stock);
                              const cleanSymbol = norm.symbol || stock;
                              const isWatch = watchlistItems.some(w => w.symbol === cleanSymbol);

                              return (
                                <div
                                  key={stock}
                                  className="inline-flex items-center space-x-1 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-secondary hover:bg-primary/15 border border-border/80 transition-all group/stock cursor-pointer"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    navigate(`/stock/${cleanSymbol}`);
                                  }}
                                  title={`查看 ${cleanSymbol} 详情`}
                                >
                                  <span className="text-foreground group-hover/stock:text-primary transition-colors">
                                    ${cleanSymbol}
                                  </span>
                                  {isWatch ? (
                                    <Check className="w-2.5 h-2.5 text-emerald-500 ml-0.5" title="已在自选股中" />
                                  ) : (
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        addStock({ symbol: cleanSymbol, name: cleanSymbol, secid: norm.eastmoneySecId });
                                      }}
                                      className="p-0.5 rounded hover:bg-primary/20 text-muted-foreground hover:text-primary transition-colors"
                                      title="加入自选股"
                                    >
                                      <Plus className="w-2.5 h-2.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 5. 板块: 重大财经日历 */}
          <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-4">
            <div className="flex items-center space-x-2 border-b border-border/50 pb-3">
              <Calendar className="w-5 h-5 text-primary" />
              <h2 className="text-lg font-bold text-foreground">重大财经日历与节点预警 (Upcoming Events)</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-muted-foreground font-semibold bg-secondary/30">
                    <th className="p-3">日期时间</th>
                    <th className="p-3">事件节点</th>
                    <th className="p-3">国家/区域</th>
                    <th className="p-3">重要性</th>
                    <th className="p-3">预测值 / 市场预期</th>
                    <th className="p-3">前值</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {data.calendar.map((item) => (
                    <tr key={item.id} className="hover:bg-secondary/40 transition-colors">
                      <td className="p-3 font-mono font-medium text-foreground">{item.date} {item.time}</td>
                      <td className="p-3 font-bold text-foreground">{item.event}</td>
                      <td className="p-3 text-muted-foreground">{item.country}</td>
                      <td className="p-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
                          HIGH
                        </span>
                      </td>
                      <td className="p-3 text-foreground font-semibold">{item.forecast || '—'}</td>
                      <td className="p-3 text-muted-foreground">{item.previous || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ===== Tab: 智能新闻 ===== */}
      {activeTab === 'news' && (
        <LiveFlashFeed />
      )}

      {/* ===== Tab: 看板数据 ===== */}
      {activeTab === 'dashboard' && (
        <div className="space-y-6">
          {/* 主力爆买 Top20 榜单 (DDE大单净量) */}
          <MainFundLeaderboard />

          {/* Full-width: Earnings Tracker */}
          <EarningsTracker />

          {/* Half-width grid: Futures + Macro */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <FuturesPositioning />
            <MacroIndicators />
          </div>
        </div>
      )}

      {/* Event Form Modal */}
      <EventFormModal
        isOpen={isFormOpen}
        onClose={() => { setIsFormOpen(false); setEditingEvent(null); }}
        onSave={handleSaveEvent}
        editingEvent={editingEvent}
      />
    </div>
  );
}
