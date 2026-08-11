import React, { useState, useEffect } from 'react';
import { RingChart } from '../charts/RingChart';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from 'recharts';
import { fetchWithRetry } from '../../services/api';
import { parseKlines } from '../../services/eastmoney';

export function SentimentPanel({ upCount = 0, downCount = 0, flatCount = 0, limitUp = 0, limitDown = 0 }) {
  const [volumeTrend, setVolumeTrend] = useState([]);

  // 从真实上证 K线接口加载近 5 日真实成交额趋势
  useEffect(() => {
    async function loadVolumeTrend() {
      try {
        const json = await fetchWithRetry('/api/kline?secid=1.000001&klt=101&lmt=5');
        const parsed = parseKlines(json);
        if (parsed.data && parsed.data.length > 0) {
          const formatted = parsed.data.map(d => ({
            day: d.date.substring(5), // MM-DD
            amount: Math.round(d.amount / 100000000), // 转化为亿元
          }));
          setVolumeTrend(formatted);
        }
      } catch (e) {
        console.warn('Failed to load volume trend:', e);
      }
    }
    loadVolumeTrend();
  }, []);

  const total = upCount + downCount + flatCount || 1;
  const upRatio = upCount / total;

  // 市场情绪温度计评分计算 (0 - 100)
  const limitRatio = (limitUp + 1) / (limitUp + limitDown + 2);
  const score = Math.round(upRatio * 50 + limitRatio * 40 + 10);
  const clampedScore = Math.min(Math.max(score, 10), 98);

  const getSentimentText = (s) => {
    if (s >= 75) return { text: '极度活跃', color: 'text-stock-up' };
    if (s >= 55) return { text: '偏乐观', color: 'text-stock-up' };
    if (s >= 40) return { text: '震荡整合', color: 'text-stock-flat' };
    return { text: '情绪低迷', color: 'text-stock-down' };
  };

  const sentiment = getSentimentText(clampedScore);

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-6">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <h3 className="font-semibold text-sm text-foreground">市场景气度面板</h3>
        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full bg-secondary ${sentiment.color}`}>
          {sentiment.text} ({clampedScore}分)
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
        {/* 1. 涨跌家数环形图 */}
        <div className="flex flex-col items-center">
          <RingChart up={upCount} down={downCount} flat={flatCount} />
          <div className="flex items-center space-x-4 text-xs mt-3">
            <span className="flex items-center text-stock-up">
              <span className="w-2.5 h-2.5 rounded-full bg-stock-up mr-1.5" />
              上涨 {upCount}
            </span>
            <span className="flex items-center text-stock-down">
              <span className="w-2.5 h-2.5 rounded-full bg-stock-down mr-1.5" />
              下跌 {downCount}
            </span>
            <span className="flex items-center text-stock-flat">
              <span className="w-2.5 h-2.5 rounded-full bg-stock-flat mr-1.5" />
              平盘 {flatCount}
            </span>
          </div>
        </div>

        {/* 2. 涨跌停计数 & 情绪温度计 */}
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-stock-up/10 border border-stock-up/20 text-center">
              <span className="text-xs text-muted-foreground block">涨停家数</span>
              <span className="text-xl font-bold font-numeric text-stock-up">{limitUp} 家</span>
            </div>
            <div className="p-3 rounded-lg bg-stock-down/10 border border-stock-down/20 text-center">
              <span className="text-xs text-muted-foreground block">跌停家数</span>
              <span className="text-xl font-bold font-numeric text-stock-down">{limitDown} 家</span>
            </div>
          </div>

          {/* 情绪温度计条 */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-muted-foreground">情绪温度计</span>
              <span className="font-bold font-numeric text-foreground">{clampedScore} / 100</span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-secondary overflow-hidden relative">
              <div
                className="h-full rounded-full bg-gradient-to-r from-stock-down via-amber-400 to-stock-up transition-all duration-500"
                style={{ width: `${clampedScore}%` }}
              />
            </div>
          </div>

          {/* 近 5 日真实成交额趋势 */}
          <div>
            <span className="text-xs text-muted-foreground block mb-2">近 5 日两市成交额趋势 (亿元)</span>
            <div className="h-24 w-full">
              {volumeTrend.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={volumeTrend} margin={{ top: 0, right: 0, left: -25, bottom: 0 }}>
                    <XAxis dataKey="day" tick={{ fontSize: 10 }} stroke="#888" />
                    <YAxis tick={{ fontSize: 10 }} stroke="#888" />
                    <Tooltip formatter={(v) => [`${v} 亿元`, '成交额']} />
                    <Bar dataKey="amount" fill="#2997ff" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">数据加载中...</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
