import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';

export function FundFlowDetail({ flowData = [] }) {
  // 取最新最近的 7 个交易日数据
  const chartData = (flowData || []).slice(-7).map(item => ({
    date: item.date ? item.date.substring(5) : '', // MM-DD
    fullDate: item.date,
    amount: Math.round((item.mainInflow || 0) / 10000), // 转化为万元
  }));

  return (
    <div className="bg-card border border-border rounded-xl p-5 space-y-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-2">
        <h4 className="font-bold text-sm text-foreground">个股主力资金近7日流动 (万元)</h4>
        <span className="text-[10px] text-muted-foreground">东方财富实时 DayKFlow API</span>
      </div>

      <div className="h-48 w-full">
        {chartData.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 10, right: 0, left: -20, bottom: 0 }}>
              <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#888" />
              <YAxis tick={{ fontSize: 10 }} stroke="#888" />
              <Tooltip formatter={(v) => [`${v} 万元`, '主力净流入']} labelFormatter={(l, items) => items?.[0]?.payload?.fullDate || l} />
              <Bar dataKey="amount" radius={[4, 4, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.amount >= 0 ? '#e53e3e' : '#38a169'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
            资金数据加载中...
          </div>
        )}
      </div>
    </div>
  );
}
