import React from 'react';
import { ResponsiveContainer, AreaChart, Area } from 'recharts';

export function MiniSparkline({ data = [], isUp = true, height = 40 }) {
  if (!data || data.length === 0) {
    // 假走势兜底
    data = Array.from({ length: 20 }, (_, i) => ({ value: 100 + (Math.sin(i) * 5) }));
  }

  const color = isUp ? '#e53e3e' : '#38a169';

  return (
    <div style={{ width: '100%', height: `${height}px` }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 2, right: 0, left: 0, bottom: 2 }}>
          <defs>
            <linearGradient id={`gradient-${isUp ? 'up' : 'down'}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.35} />
              <stop offset="95%" stopColor={color} stopOpacity={0.0} />
            </linearGradient>
          </defs>
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={1.8}
            fillOpacity={1}
            fill={`url(#gradient-${isUp ? 'up' : 'down'})`}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
