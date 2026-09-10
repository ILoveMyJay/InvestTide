import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { STRATEGIES_META, runAllStrategies } from '../strategies';
import { parseKlines } from '../services/eastmoney';
import { fetchWithRetry } from '../services/api';
import { useWatchlist } from '../hooks/useWatchlist';
import { getSecId } from '../utils/constants';
import { SignalCard } from '../components/signals/SignalCard';
import { StrategyInfo } from '../components/signals/StrategyInfo';
import { Zap, ShieldCheck, RefreshCw, Layers, Calendar, PlusCircle, ArrowRight } from 'lucide-react';

export function Signals() {
  const navigate = useNavigate();
  const [activeStrategy, setActiveStrategy] = useState('ALL');
  const [selectedGroup, setSelectedGroup] = useState('全部');
  const [timeWindow, setTimeWindow] = useState(30); // 15, 30, 60 天
  const [signals, setSignals] = useState([]);
  const [loading, setLoading] = useState(true);
  const { items: watchlistItems } = useWatchlist();

  // 提取用户现有的所有自选分组
  const groups = useMemo(() => {
    const set = new Set(['全部']);
    (watchlistItems || []).forEach(item => {
      if (item.group_name) set.add(item.group_name);
    });
    return Array.from(set);
  }, [watchlistItems]);

  // 根据选中分组筛选待扫描的股票
  const targetWatchlist = useMemo(() => {
    if (!watchlistItems || watchlistItems.length === 0) return [];
    if (selectedGroup === '全部') return watchlistItems;
    return watchlistItems.filter(item => (item.group_name || '全部') === selectedGroup);
  }, [watchlistItems, selectedGroup]);

  // 100% 基于用户关注的股票列表拉取真实 K 线进行策略扫描
  const computeSignals = async () => {
    setLoading(true);
    let allDetected = [];

    // 若自选股为空，兜底采样核心龙头股；若有自选股，100% 扫描用户选定的自选股！
    const stocksToScan = targetWatchlist.length > 0
      ? targetWatchlist.map(item => ({
          code: item.symbol,
          name: item.name || item.symbol,
          secid: item.secid || getSecId(item.symbol),
        }))
      : [
          { code: '603986', name: '兆易创新', secid: '1.603986' },
          { code: '600519', name: '贵州茅台', secid: '1.600519' },
          { code: '300750', name: '宁德时代', secid: '0.300750' },
        ];

    // Process in batches of 5 for controlled concurrency
    const BATCH_SIZE = 5;
    for (let i = 0; i < stocksToScan.length; i += BATCH_SIZE) {
      const batch = stocksToScan.slice(i, i + BATCH_SIZE);
      const results = await Promise.allSettled(
        batch.map(async (stock) => {
          try {
            const [kRes, ddeRes] = await Promise.allSettled([
              fetchWithRetry(`/api/kline?secid=${stock.secid}&klt=101&lmt=150`),
              fetchWithRetry(`/api/dde?code=${stock.code}&days=150`),
            ]);

            let klines = [];
            if (kRes.status === 'fulfilled') {
              const parsed = parseKlines(kRes.value);
              klines = parsed.data || [];
            }

            if (klines.length > 0) {
              // 若 DDE 异步请求成功，将历史 DDE 指标按日期合并至 K 线
              if (ddeRes.status === 'fulfilled' && ddeRes.value?.success && Array.isArray(ddeRes.value.history)) {
                const ddeMap = new Map();
                ddeRes.value.history.forEach(item => {
                  if (item.date) ddeMap.set(item.date, item);
                });

                klines = klines.map(k => {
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
              }

              const detected = runAllStrategies(klines, timeWindow);
              return detected.map(sig => ({
                ...sig,
                stockName: stock.name,
                symbol: stock.code,
              }));
            }
          } catch (e) {
            console.warn(`Signal compute failed for ${stock.code}:`, e);
          }
          return [];
        })
      );
      results.forEach(result => {
        if (result.status === 'fulfilled' && result.value) {
          allDetected.push(...result.value);
        }
      });
    }

    // 按日期与置信度由新到旧排序
    allDetected.sort((a, b) => {
      const tsA = a.date ? new Date(a.date).getTime() : 0;
      const tsB = b.date ? new Date(b.date).getTime() : 0;
      return tsB - tsA;
    });

    setSignals(allDetected);
    setLoading(false);
  };

  useEffect(() => {
    computeSignals();
  }, [watchlistItems, selectedGroup, timeWindow]);

  const filteredSignals = signals.filter(sig => {
    if (activeStrategy === 'ALL') return true;
    return sig.code === activeStrategy;
  });

  const buyCount = filteredSignals.filter(s => s.type === 'BUY').length;
  const sellCount = filteredSignals.filter(s => s.type === 'SELL').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 1. 页头统计与控制中心 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border rounded-xl p-5 shadow-sm">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <Zap className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-foreground">自选股策略信号雷达系统</h2>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/15 text-primary border border-primary/20">
              已对准关注池 ({targetWatchlist.length} 只)
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            专注扫描您所关注自选股的实时买卖临界点（包含 DDE 连续飘红、神奇九转 TD9、黄金坑反弹等经典策略）。
          </p>
        </div>

        {/* 信号统计徽章与控制 */}
        <div className="flex items-center space-x-3">
          <div className="px-3.5 py-1.5 rounded-xl bg-stock-up/10 border border-stock-up/20 text-center">
            <span className="text-[10px] text-muted-foreground block font-medium">看涨/买入信号</span>
            <span className="text-base font-bold font-numeric text-stock-up">{buyCount} 个</span>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-stock-down/10 border border-stock-down/20 text-center">
            <span className="text-[10px] text-muted-foreground block font-medium">避险/卖出信号</span>
            <span className="text-base font-bold font-numeric text-stock-down">{sellCount} 个</span>
          </div>
          <button
            onClick={computeSignals}
            disabled={loading}
            className="p-2.5 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-foreground transition-all"
            title="重新扫描自选股策略信号"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 2. 筛选控制栏：自选分组 + 时间窗口 */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-card/60 border border-border/80 rounded-xl p-3">
        {/* 自选分组筛选 */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1 text-xs text-muted-foreground font-semibold mr-1">
            <Layers className="w-3.5 h-3.5" />
            <span>自选分组:</span>
          </div>
          <div className="flex items-center space-x-1">
            {groups.map(grp => (
              <button
                key={grp}
                onClick={() => setSelectedGroup(grp)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  selectedGroup === grp
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground bg-secondary/50'
                }`}
              >
                {grp}
              </button>
            ))}
          </div>
        </div>

        {/* 扫描周期选择 */}
        <div className="flex items-center space-x-2">
          <div className="flex items-center space-x-1 text-xs text-muted-foreground font-semibold mr-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>信号跨度:</span>
          </div>
          <div className="flex items-center space-x-1 bg-secondary/80 p-0.5 rounded-lg">
            {[
              { days: 15, label: '近 15 天' },
              { days: 30, label: '近 30 天' },
              { days: 60, label: '近 60 天' },
            ].map(w => (
              <button
                key={w.days}
                onClick={() => setTimeWindow(w.days)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all ${
                  timeWindow === w.days
                    ? 'bg-card text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. 策略类型筛选器 Tab */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
        {STRATEGIES_META.map(st => (
          <button
            key={st.id}
            onClick={() => setActiveStrategy(st.id)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
              activeStrategy === st.id
                ? 'bg-primary text-primary-foreground border-primary shadow-sm shadow-primary/20'
                : 'bg-card text-muted-foreground border-border hover:text-foreground hover:bg-secondary'
            }`}
          >
            {st.name}
          </button>
        ))}
      </div>

      {/* 4. 信号卡片列表与空状态 */}
      {loading ? (
        <div className="p-12 text-center text-xs text-muted-foreground space-y-3 bg-card border border-border rounded-xl">
          <div className="animate-spin w-7 h-7 border-2 border-primary border-t-transparent rounded-full mx-auto" />
          <p className="font-semibold text-foreground">正在深度扫描您关注的 {targetWatchlist.length} 只股票策略信号...</p>
          <p className="text-[11px] text-muted-foreground">严格计算日线形态与 DDE 资金流，请稍候</p>
        </div>
      ) : filteredSignals.length === 0 ? (
        <div className="p-10 text-center bg-card border border-border rounded-xl space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-secondary/80 flex items-center justify-center mx-auto text-muted-foreground">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="font-bold text-foreground text-sm">
              近 {timeWindow} 天内，选定自选股暂无触发「{STRATEGIES_META.find(s => s.id === activeStrategy)?.name || '当前策略'}」的临界点
            </p>
            <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
              您当前【{selectedGroup}】分组中共有 {targetWatchlist.length} 只股票处于平稳震荡或蓄势状态。您可以添加更多关注标的，或切换时间跨度至“近 60 天”查看历史关键转折点。
            </p>
          </div>

          <div className="flex items-center justify-center space-x-3 pt-2">
            <button
              onClick={() => setTimeWindow(60)}
              className="px-4 py-2 rounded-xl bg-secondary text-xs font-semibold text-foreground hover:bg-secondary/80 transition-colors"
            >
              扩大至近 60 天查看
            </button>
            <button
              onClick={() => navigate('/watchlist')}
              className="flex items-center px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:bg-primary/90 transition-all shadow-sm"
            >
              <PlusCircle className="w-3.5 h-3.5 mr-1.5" />
              管理自选股
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSignals.map((sig, idx) => (
            <SignalCard key={idx} signal={sig} />
          ))}
        </div>
      )}

      {/* 5. 底部策略原理说明卡 */}
      <StrategyInfo />
    </div>
  );
}
