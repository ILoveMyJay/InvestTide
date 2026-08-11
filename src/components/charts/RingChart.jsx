import React from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';

export function RingChart({ up = 2500, down = 1800, flat = 300 }) {
  const total = up + down + flat || 1;
  const upRatio = Math.round((up / total) * 100);

  const data = [
    { name: '上涨', value: up, color: '#e53e3e' },
    { name: '下跌', value: down, color: '#38a169' },
    { name: '平盘', value: flat, color: '#718096' },
  ];

  return (
    <div className="relative flex flex-col items-center justify-center w-48 h-48">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={60}
            outerRadius={80}
            paddingAngle={3}
            dataKey="value"
            startAngle={90}
            endAngle={-270}
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} stroke="none" />
            ))}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      {/* 居中比率文字 */}
      <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
        <span className="text-3xl font-bold font-numeric text-stock-up">{upRatio}%</span>
        <span className="text-xs text-muted-foreground mt-0.5">上涨占比</span>
      </div>
    </div>
  );
}
