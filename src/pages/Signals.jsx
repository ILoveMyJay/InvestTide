import React, { useState, useEffect } from 'react';
import { STRATEGIES_META, runAllStrategies } from '../strategies';
import { parseKlines } from '../services/eastmoney';
import { fetchWithRetry } from '../services/api';
import { useWatchlist } from '../hooks/useWatchlist';
import { getSecId } from '../utils/constants';
import { SignalCard } from '../components/signals/SignalCard';
import { StrategyInfo } from '../components/signals/StrategyInfo';
import { Zap, ShieldCheck, RefreshCw } from 'lucide-react';

export function Signals() {
  const [activeStrategy, setActiveStrategy] = useState('ALL');
  const [signals, setSignals] = useState([]);
  const [loading, setLoading] = useState(true);
  const { items: watchlistItems } = useWatchlist();

  // 100% 基于用户自选股列表拉取真实 K 线进行策略扫描
  const computeSignals = async () => {
    setLoading(true);
    let allDetected = [];

    // 若自选股为空，兜底采样热门龙头股；若有自选股，100% 扫描用户自选股！
    const stocksToScan = (watchlistItems && watchlistItems.length > 0)
      ? watchlistItems.map(item => ({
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
              fetchWithRetry(`/api/kline?secid=${stock.secid}&klt=101&lmt=120`),
              fetchWithRetry(`/api/dde?code=${stock.code}&days=120`),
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

              const detected = runAllStrategies(klines);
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
  }, [watchlistItems]);

  const filteredSignals = signals.filter(sig => {
    if (activeStrategy === 'ALL') return true;
    return sig.code === activeStrategy;
  });

  const buyCount = filteredSignals.filter(s => s.type === 'BUY').length;
  const sellCount = filteredSignals.filter(s => s.type === 'SELL').length;

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 页头统计与信息 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-card border border-border rounded-xl p-5 shadow-sm">
        <div>
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary">
              <Zap className="w-5 h-5" />
            </div>
            <h2 className="text-lg font-bold text-foreground">自选股策略信号扫描系统</h2>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            仅精准扫描您【自选股】列表中股票的近 30 天实时策略信号（100% 东方财富 Live API）。
          </p>
        </div>

        {/* 信号统计徽章与手动重新扫描按钮 */}
        <div className="flex items-center space-x-4">
          <div className="px-4 py-2 rounded-xl bg-stock-up/10 border border-stock-up/20 text-center">
            <span className="text-[11px] text-muted-foreground block font-medium">看涨/买入信号</span>
            <span className="text-lg font-bold font-numeric text-stock-up">{buyCount} 个</span>
          </div>
          <div className="px-4 py-2 rounded-xl bg-stock-down/10 border border-stock-down/20 text-center">
            <span className="text-[11px] text-muted-foreground block font-medium">看跌/卖出信号</span>
            <span className="text-lg font-bold font-numeric text-stock-down">{sellCount} 个</span>
          </div>
          <button
            onClick={computeSignals}
            disabled={loading}
            className="p-2 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-foreground transition-all"
            title="重新扫描自选股策略信号"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* 策略筛选器 Tab */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-2 scrollbar-none">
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

      {/* 信号卡片列表 */}
      {loading ? (
        <div className="p-12 text-center text-xs text-muted-foreground space-y-2">
          <div className="animate-spin w-6 h-6 border-2 border-primary border-t-transparent rounded-full mx-auto" />
          <p>正在扫描您自选股列表中的股票信号...</p>
        </div>
      ) : filteredSignals.length === 0 ? (
        <div className="p-12 text-center bg-card border border-border rounded-xl space-y-2">
          <ShieldCheck className="w-8 h-8 text-muted-foreground mx-auto" />
          <p className="font-semibold text-foreground text-sm">近 30 天内暂无触发的策略信号</p>
          <p className="text-xs text-muted-foreground">当前自选股分类下近一个月未触发该技术策略的买卖临界点。</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredSignals.map((sig, idx) => (
            <SignalCard key={idx} signal={sig} />
          ))}
        </div>
      )}

      {/* 底部策略原理说明卡 */}
      <StrategyInfo />
    </div>
  );
}
