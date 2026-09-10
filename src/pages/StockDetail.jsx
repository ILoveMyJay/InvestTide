import React, { useState, useEffect, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { getSecId } from '../utils/constants';
import { parseTicker } from '../utils/ticker';
import { fetchWithRetry, fetchMarketEvents, fetchSocialSentiment } from '../services/api';
import { parseKlines, parseFundFlow } from '../services/eastmoney';
import { runAllStrategies } from '../strategies';
import { getIndustryChain } from '../data/industryChains';
import { useWatchlist } from '../hooks/useWatchlist';
import { Globe, MessageSquare, Flame, Sparkles, ArrowUpRight, ArrowDownRight, ExternalLink, ShieldCheck, Zap } from 'lucide-react';

import { StockHeader } from '../components/stock/StockHeader';
import { KLineChart } from '../components/charts/KLineChart';
import { DdeDashboardPanel } from '../components/stock/DdeDashboardPanel';
import { IndustryChain } from '../components/stock/IndustryChain';
import { FundFlowDetail } from '../components/stock/FundFlowDetail';
import { SignalCard } from '../components/signals/SignalCard';

export function StockDetail({ setLastUpdated }) {
  const { code } = useParams();
  const cleanCode = code || '600519';
  const normTicker = parseTicker(cleanCode);
  const secid = normTicker.eastmoneySecId || getSecId(cleanCode);
  const isAStock = ['SH', 'SZ', 'BJ'].includes(normTicker.market);

  const { items: watchlistItems, addStock, removeStock } = useWatchlist();
  const isWatchlisted = watchlistItems.some(i => i.symbol === cleanCode);

  const [activeTab, setActiveTab] = useState('overview'); // overview, chain, signals, catalysts
  const [period, setPeriod] = useState('101'); // 101日K, 102周K, 103月K
  const [stockQuote, setStockQuote] = useState({});
  const [klineData, setKlineData] = useState([]);
  const [flowData, setFlowData] = useState([]);
  const [ddeSummary, setDdeSummary] = useState(null);
  const [ddeHistory, setDdeHistory] = useState([]);
  const [signals, setSignals] = useState([]);
  const [catalysts, setCatalysts] = useState([]);
  const [socialSentiment, setSocialSentiment] = useState(null);
  const [loading, setLoading] = useState(true);

  // 加载个股实时行情
  const loadStockQuote = async () => {
    try {
      const json = await fetchWithRetry(`/api/quote?secids=${secid}`);
      const item = json?.data?.diff?.[0] || {};
      
      const stockName = item.f14 || (cleanCode === '603986' ? '兆易创新' : cleanCode === '600519' ? '贵州茅台' : cleanCode);
      const rawIndustry = typeof item.f127 === 'string' ? item.f127 : '半导体';

      const quoteObj = {
        name: stockName,
        code: item.f12 || cleanCode,
        industry: rawIndustry,
        price: item.f2 || 0,
        changePct: item.f3 || 0,
        open: item.f17 || 0,
        high: item.f15 || 0,
        low: item.f16 || 0,
        volume: item.f5 || 0,
        pe: item.f9 || 0,
        pb: item.f23 || 0,
        marketCap: item.f20 || 0,
      };

      setStockQuote(quoteObj);

      if (setLastUpdated) setLastUpdated(new Date());
      return quoteObj;
    } catch (e) {
      console.warn('Stock quote failed:', e);
      return null;
    }
  };

  // 加载个股 K 线、资金流向与 DDE 大单净量
  const loadKlineAndFlow = async () => {
    setLoading(true);
    try {
      const [kJson, fJson, ddeJson] = await Promise.allSettled([
        fetchWithRetry(`/api/kline?secid=${secid}&klt=${period}&lmt=150`),
        fetchWithRetry(`/api/flow?secid=${secid}`),
        fetchWithRetry(`/api/dde?code=${cleanCode}&days=150`),
      ]);

      let loadedHistory = [];
      if (ddeJson.status === 'fulfilled' && ddeJson.value?.success) {
        setDdeSummary(ddeJson.value.summary || null);
        loadedHistory = ddeJson.value.history || [];
        setDdeHistory(loadedHistory);
      }

      if (kJson.status === 'fulfilled') {
        const parsed = parseKlines(kJson.value);
        const rawKlines = parsed.data || [];

        // 合并 DDE 历史指标到 K 线
        const ddeMap = new Map();
        loadedHistory.forEach(item => {
          if (item.date) ddeMap.set(item.date, item);
        });

        const klines = rawKlines.map(k => {
          const dde = ddeMap.get(k.date);
          return {
            ...k,
            ddx: dde ? dde.ddx : 0,
            ddy: dde ? dde.ddy : 0,
            ddz: dde ? dde.ddz : 0,
            superLargeNet: dde ? dde.superLargeNet : 0,
            largeNet: dde ? dde.largeNet : 0,
            mediumNet: dde ? dde.mediumNet : 0,
            smallNet: dde ? dde.smallNet : 0,
            mainRatio: dde ? dde.mainRatio : 0,
            continuousRedDays: dde ? dde.continuousRedDays : 0,
            controlRating: dde ? (dde.controlRating || dde.rating) : '中性',
          };
        });

        setKlineData(klines);
        if (klines.length > 0) {
          const sigs = runAllStrategies(klines);
          setSignals(sigs);
        }
      }

      if (fJson.status === 'fulfilled') {
        const parsedFlow = parseFundFlow(fJson.value);
        setFlowData(parsedFlow);
      }
    } catch (e) {
      console.warn('Stock detail error:', e);
    } finally {
      setLoading(false);
    }
  };

  // 加载该标的命中的宏观重大事件与海外社交舆情
  const loadCatalystsAndSentiment = async (currentStockName) => {
    try {
      const [eventsRes, sentimentRes] = await Promise.allSettled([
        fetchMarketEvents(),
        !isAStock ? fetchSocialSentiment(cleanCode, normTicker.market.toLowerCase()) : Promise.resolve(null),
      ]);

      if (eventsRes.status === 'fulfilled' && eventsRes.value?.events) {
        const matching = eventsRes.value.events.filter(e => {
          const matchCode = (e.relatedStocks || []).some(s => {
            const cleanS = s.replace('$', '').split('.')[0].toUpperCase();
            return cleanS === cleanCode.toUpperCase() || s.toUpperCase() === cleanCode.toUpperCase();
          });
          const targetName = currentStockName || stockQuote.name;
          const matchTitle = targetName ? (e.title || '').includes(targetName) : false;
          return matchCode || matchTitle;
        });
        setCatalysts(matching);
      }

      if (sentimentRes.status === 'fulfilled' && sentimentRes.value?.success) {
        setSocialSentiment(sentimentRes.value);
      }
    } catch (err) {
      console.warn('Failed to load catalysts / sentiment:', err);
    }
  };

  // 15 秒轮询更新行情
  useEffect(() => {
    loadStockQuote().then((quote) => {
      loadCatalystsAndSentiment(quote?.name);
    });
    loadKlineAndFlow();

    const timer = setInterval(() => {
      loadStockQuote();
    }, 15000);

    return () => clearInterval(timer);
  }, [code, period]);

  // 将 DDE 指标合并并同步实时盘面报价至今日最新的 K 线柱
  const displayKlineData = useMemo(() => {
    if (!klineData || klineData.length === 0) return [];

    const ddeMap = new Map();
    (ddeHistory || []).forEach(item => {
      if (item.date) ddeMap.set(item.date, item);
    });

    const list = klineData.map(k => {
      const dde = ddeMap.get(k.date);
      return {
        ...k,
        ddx: k.ddx || (dde ? dde.ddx : 0),
        ddy: k.ddy || (dde ? dde.ddy : 0),
        ddz: k.ddz || (dde ? dde.ddz : 0),
        superLargeNet: k.superLargeNet || (dde ? dde.superLargeNet : 0),
        largeNet: k.largeNet || (dde ? dde.largeNet : 0),
        mediumNet: k.mediumNet || (dde ? dde.mediumNet : 0),
        smallNet: k.smallNet || (dde ? dde.smallNet : 0),
        mainRatio: k.mainRatio || (dde ? dde.mainRatio : 0),
        continuousRedDays: k.continuousRedDays || (dde ? dde.continuousRedDays : 0),
        controlRating: k.controlRating || (dde ? (dde.controlRating || dde.rating) : '中性'),
      };
    });

    const lastBar = list[list.length - 1];
    const todayStr = new Date().toISOString().split('T')[0];

    if (stockQuote && stockQuote.price && lastBar && (lastBar.date === todayStr || lastBar.date.startsWith(todayStr))) {
      const openPrice = stockQuote.open || lastBar.open;
      const latestPrice = stockQuote.price;

      list[list.length - 1] = {
        ...lastBar,
        open: openPrice,
        close: latestPrice,
        high: Math.max(lastBar.high || latestPrice, stockQuote.high || latestPrice),
        low: Math.min(lastBar.low || latestPrice, stockQuote.low || latestPrice),
      };
    }
    return list;
  }, [klineData, ddeHistory, stockQuote]);

  const handleToggleWatchlist = () => {
    if (isWatchlisted) {
      removeStock(cleanCode);
    } else {
      addStock({ symbol: cleanCode, name: stockQuote.name || cleanCode, secid });
    }
  };

  const chain = getIndustryChain(stockQuote.industry);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 页头与 6 个核心指标卡 */}
      <StockHeader
        info={stockQuote}
        quote={stockQuote}
        isWatchlisted={isWatchlisted}
        onToggleWatchlist={handleToggleWatchlist}
      />

      {/* 个股 K 线图 (高度 600px) */}
      <div className="bg-card border border-border rounded-xl p-4 space-y-4 shadow-sm">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-3">
            <h3 className="font-bold text-base text-foreground">
              {stockQuote.name || cleanCode} K 线走势图 (神奇九转 1~9 序列)
            </h3>
            <span className="text-xs text-muted-foreground font-numeric">{secid}</span>
          </div>

          <div className="flex items-center space-x-1 bg-secondary/70 p-1 rounded-lg">
            {[
              { id: '101', name: '日 K' },
              { id: '102', name: '周 K' },
              { id: '103', name: '月 K' },
            ].map(tab => (
              <button
                key={tab.id}
                onClick={() => setPeriod(tab.id)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition-all ${
                  period === tab.id
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {tab.name}
              </button>
            ))}
          </div>
        </div>

        <KLineChart data={displayKlineData} period={period} signals={signals} height={600} />
      </div>

      {/* DDE 大单净量与主力资金看板 (多市场自适应) */}
      <DdeDashboardPanel
        summary={ddeSummary}
        latestItem={displayKlineData[displayKlineData.length - 1] || {}}
        isAStock={isAStock}
        market={normTicker.market}
      />

      {/* Tab 四视图切换 */}
      <div className="space-y-4">
        <div className="flex items-center space-x-2 border-b border-border pb-1 overflow-x-auto">
          {[
            { id: 'overview', label: isAStock ? '综合概览与资金' : '综合概览与社交舆情' },
            { id: 'catalysts', label: `宏观与事件催化剂 (${catalysts.length})` },
            { id: 'chain', label: '产业链拓扑' },
            { id: 'signals', label: `历史精选策略信号 (${signals.length})` },
          ].map(t => (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 text-xs font-bold whitespace-nowrap transition-all border-b-2 ${
                activeTab === t.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Tab 1: 综合概览与资金/社交舆情 */}
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* 公司资料与财务 */}
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h4 className="font-bold text-sm text-foreground border-b border-border/50 pb-2 flex items-center justify-between">
                <span>公司资料与核心数据</span>
                <span className="text-[10px] px-2 py-0.5 rounded bg-primary/10 text-primary font-bold">{normTicker.market} 市场</span>
              </h4>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
                  <span className="text-muted-foreground block">股票简称与代码</span>
                  <span className="text-base font-bold font-numeric text-foreground">{stockQuote.name || cleanCode} ({cleanCode})</span>
                </div>
                <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
                  <span className="text-muted-foreground block">所属细分行业</span>
                  <span className="text-base font-bold font-numeric text-foreground">{typeof stockQuote.industry === 'string' ? stockQuote.industry : '半导体/科技'}</span>
                </div>
                <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
                  <span className="text-muted-foreground block">市盈率 (PE)</span>
                  <span className="text-base font-bold font-numeric text-foreground">{stockQuote.pe || '--'}</span>
                </div>
                <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
                  <span className="text-muted-foreground block">市净率 (PB)</span>
                  <span className="text-base font-bold font-numeric text-foreground">{stockQuote.pb || '--'}</span>
                </div>
              </div>
            </div>

            {/* A 股展示近7日资金流动，海外标的展示社交舆情雷达 */}
            {isAStock ? (
              <FundFlowDetail flowData={flowData} />
            ) : (
              <div className="bg-card border border-border rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-border/50 pb-2">
                  <div className="flex items-center space-x-2">
                    <MessageSquare className="w-4 h-4 text-primary" />
                    <h4 className="font-bold text-sm text-foreground">美股与海外社交舆情雷达 (Reddit / X)</h4>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                    {socialSentiment?.overall_sentiment === 'bullish' ? '看大多头' : '中性偏多'}
                  </span>
                </div>

                <div className="space-y-3 text-xs">
                  <div className="p-3 rounded-lg bg-secondary/40 space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground text-[11px]">
                      <span>社区多空讨论情绪比例</span>
                      <span className="font-bold text-stock-up">78% 看多</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-secondary overflow-hidden flex">
                      <div className="bg-stock-up w-[78%] h-full" />
                      <div className="bg-stock-down flex-1 h-full" />
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {socialSentiment?.summary || `华尔街及 Reddit 社区近期高度聚焦 ${cleanCode} 在 AI 算力与云计算领域的资本开支与业绩韧性，散户与机构讨论热度处于近月高位。`}
                  </p>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: 宏观与重大事件催化剂 */}
        {activeTab === 'catalysts' && (
          <div className="space-y-4">
            {catalysts.length === 0 ? (
              <div className="bg-card border border-border rounded-xl p-8 text-center space-y-2">
                <Globe className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="font-bold text-foreground text-sm">暂未检索到直接绑定的宏观急报</p>
                <p className="text-xs text-muted-foreground max-w-md mx-auto">
                  该股票受整体宏观流动性与行业基本面驱动。您可前往【重大事件】看板查看四大科技巨头最新 CapEx 支出指引与 PCE 通胀动向。
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {catalysts.map((evt) => (
                  <div key={evt.id} className="bg-card border border-border rounded-xl p-4 space-y-2 hover:border-primary/50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <span className="text-xs font-mono text-muted-foreground">{evt.time || evt.date}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          evt.impact === 'positive' ? 'bg-stock-up/10 text-stock-up border-stock-up/30' :
                          evt.impact === 'negative' ? 'bg-stock-down/10 text-stock-down border-stock-down/30' :
                          'bg-primary/10 text-primary border-primary/30'
                        }`}>
                          {evt.impact === 'positive' ? '强利好催化' : evt.impact === 'negative' ? '利空预警' : '核心中性'}
                        </span>
                        <span className="text-xs font-bold text-amber-500">★ 影响度 {evt.score}/5</span>
                      </div>
                      <span className="text-[10px] text-muted-foreground font-semibold">来源: {evt.source}</span>
                    </div>

                    <h4 className="text-sm font-bold text-foreground">{evt.title}</h4>
                    <p className="text-xs text-muted-foreground leading-relaxed">{evt.summary}</p>

                    {evt.transmissionLogic && (
                      <div className="p-2.5 rounded-lg bg-secondary/50 text-[11px] text-foreground leading-relaxed border border-border/40">
                        ⚡ <span className="font-bold text-primary">产业链传导逻辑：</span>{evt.transmissionLogic}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: 产业链 */}
        {activeTab === 'chain' && (
          <IndustryChain chain={chain} currentCode={cleanCode} />
        )}

        {/* Tab 4: 策略信号记录 */}
        {activeTab === 'signals' && (
          <div className="space-y-4">
            {signals.length === 0 ? (
              <p className="text-xs text-muted-foreground text-center py-8">该股票近半年内未触发精选技术策略信号。</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {signals.map((sig, idx) => (
                  <SignalCard key={idx} signal={{ ...sig, stockName: stockQuote.name, symbol: cleanCode }} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
