import React, { useState, useEffect } from 'react';
import { INDEX_KEYS, INDEX_MAP } from '../utils/constants';
import { fetchWithRetry } from '../services/api';
import { parseIndices, parseKlines } from '../services/eastmoney';
import { IndexCard } from '../components/market/IndexCard';
import { SentimentPanel } from '../components/market/SentimentPanel';
import { FundFlowPanel } from '../components/market/FundFlowPanel';
import { KLineChart } from '../components/charts/KLineChart';
import { EventTickerBanner } from '../components/events/EventTickerBanner';

export function MarketOverview({ setLastUpdated }) {
  const [selectedSecid, setSelectedSecid] = useState('1.000001'); // 默认上证指数
  const [indicesData, setIndicesData] = useState({});
  const [klineData, setKlineData] = useState([]);
  const [period, setPeriod] = useState('101'); // 101日K, 102周K, 103月K
  const [chartHeight, setChartHeight] = useState(660); // 默认 660px，高容限防剪切
  const [klineLoading, setKlineLoading] = useState(false);
  const [marketStats, setMarketStats] = useState({});
  const [sectorFlows, setSectorFlows] = useState([]);

  // 拉取 8 大指数行情
  const loadIndices = async () => {
    try {
      const json = await fetchWithRetry('/api/indices');
      const parsed = parseIndices(json);
      setIndicesData(parsed);
      setLastUpdated(new Date());
    } catch (e) {
      console.warn('Failed to load indices:', e);
    }
  };

  // 拉取大盘 K 线
  const loadKline = async () => {
    setKlineLoading(true);
    try {
      const json = await fetchWithRetry(`/api/kline?secid=${selectedSecid}&klt=${period}&lmt=300`);
      const parsed = parseKlines(json);
      const klineList = Array.isArray(parsed) ? parsed : (parsed?.data || []);
      setKlineData(klineList);
    } catch (e) {
      console.warn('Failed to load kline:', e);
    } finally {
      setKlineLoading(false);
    }
  };

  // 拉取市场涨跌分布与板块资金
  const loadMarketMeta = async () => {
    try {
      const [marketRes, sectorRes] = await Promise.all([
        fetchWithRetry('/api/market').catch(() => null),
        fetchWithRetry('/api/sectors').catch(() => null)
      ]);

      if (marketRes) setMarketStats(marketRes);

      if (sectorRes && sectorRes.data && sectorRes.data.diff) {
        const flows = sectorRes.data.diff.map((item) => ({
          name: item.f14,
          code: item.f12,
          pct: item.f3,
          netFlow: item.f62, // 净流入
        }));
        setSectorFlows(flows);
      }
    } catch (e) {
      console.warn('Failed to load market meta:', e);
    }
  };

  useEffect(() => {
    loadIndices();
    loadMarketMeta();

    const timer = setInterval(() => {
      loadIndices();
      loadMarketMeta();
    }, 15000); // 15秒静默轮询

    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    loadKline();
  }, [selectedSecid, period]);

  // 全 A 股（沪市 + 深市）完整涨跌家数统计
  const shIndex = indicesData['000001'] || {};
  const szIndex = indicesData['399001'] || {};

  const upCount = (shIndex.upCount || 0) + (szIndex.upCount || 0);
  const downCount = (shIndex.downCount || 0) + (szIndex.downCount || 0);
  const flatCount = (shIndex.flatCount || 0) + (szIndex.flatCount || 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 0. 顶部全球宏观急报跑马灯 Banner */}
      <EventTickerBanner />

      {/* 1. 全球 8 大指数卡片网格 */}
      <div>
        <h2 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-3">
          全球核心指数行情
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {INDEX_KEYS.map((code) => {
            const meta = INDEX_MAP[code];
            const data = indicesData[code] || { name: meta.name, price: 0, changePct: 0 };
            return (
              <IndexCard
                key={code}
                indexData={data}
                isSelected={selectedSecid === meta.secid}
                onClick={() => setSelectedSecid(meta.secid)}
              />
            );
          })}
        </div>
      </div>

      {/* 2. 大盘 K 线图 (高度 600px) */}
      <div className="bg-card border border-border rounded-xl p-4 space-y-4">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-3 flex-wrap gap-y-1">
            <h3 className="font-bold text-base text-foreground">
              {Object.values(INDEX_MAP).find(i => i.secid === selectedSecid)?.name || '大盘走势图'}
            </h3>
            <span className="text-xs text-muted-foreground font-numeric bg-secondary/80 px-2 py-0.5 rounded">{selectedSecid}</span>
            {(() => {
              const curMeta = Object.values(INDEX_MAP).find(i => i.secid === selectedSecid);
              const curData = curMeta ? indicesData[curMeta.code] : null;
              if (curData && curData.price > 0) {
                const isUp = curData.changePct >= 0;
                return (
                  <span className={`text-xs font-numeric font-bold px-2 py-0.5 rounded ${
                    isUp ? 'bg-red-500/10 text-red-500 border border-red-500/20' : 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20'
                  }`}>
                    {curData.price.toFixed(2)} ({isUp ? '+' : ''}{curData.changePct.toFixed(2)}%)
                  </span>
                );
              }
              return null;
            })()}
            {klineLoading && (
              <span className="text-xs text-primary animate-pulse flex items-center gap-1 font-medium ml-1">
                <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block" />
                行情加载中...
              </span>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* 图表高度调节 */}
            <div className="flex items-center space-x-1 bg-secondary/70 p-1 rounded-lg">
              <span className="text-[11px] text-muted-foreground px-1.5 font-medium">高度:</span>
              {[
                { h: 660, label: '标准(660px)' },
                { h: 780, label: '大图(780px)' },
                { h: 900, label: '全景(900px)' },
              ].map(item => (
                <button
                  key={item.h}
                  onClick={() => setChartHeight(item.h)}
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all ${
                    chartHeight === item.h
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {/* 周期切换按钮 (日K/周K/月K) */}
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
        </div>

        {/* KLineChart 蜡烛主图 (动态高度，默认 660px) */}
        <KLineChart data={klineData} period={period} height={chartHeight} />
      </div>

      {/* 3. 市场景气度面板 */}
      <SentimentPanel
        upCount={upCount}
        downCount={downCount}
        flatCount={flatCount}
        limitUp={marketStats.limitUpCount || 52}
        limitDown={marketStats.limitDownCount || 6}
      />

      {/* 4. 资金流向面板 */}
      <FundFlowPanel sectorFlows={sectorFlows} />
    </div>
  );
}
