import React from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ReferenceLine } from 'recharts';
import { Activity, Info } from 'lucide-react';

export function PceTrackerPanel({ pceData }) {
  if (!pceData || pceData.length === 0) {
    return (
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
              <Activity className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">美国 Core PCE 核心通胀月度走势</h3>
              <p className="text-[11px] text-muted-foreground">美国商务部 (BEA) 每月公布 · 美联储 2.0% 通胀锚</p>
            </div>
          </div>
        </div>
        <div className="p-6 text-center text-xs text-muted-foreground">
          暂无 Core PCE 通胀数据
        </div>
      </div>
    );
  }

  const data = pceData;
  const latest = data[data.length - 1] || { corePceYoY: 0, month: '最新' };

  return (
    <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
            <Activity className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">美国 Core PCE 核心通胀月度走势</h3>
            <p className="text-[11px] text-muted-foreground">美国商务部 (BEA) 每月公布 · 美联储 2.0% 通胀锚</p>
          </div>
        </div>
        <div className="text-right">
          <span className="text-xs font-mono font-bold text-emerald-400 block">
            最新 {latest.corePceYoY}% (同比)
          </span>
          <span className="text-[10px] text-muted-foreground">公布于 {latest.month}</span>
        </div>
      </div>

      <div className="h-52 w-full pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="pceGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
            <XAxis dataKey="month" stroke="#888888" fontSize={11} tickLine={false} />
            <YAxis stroke="#888888" fontSize={11} domain={[1.5, 3.5]} tickLine={false} unit="%" />
            <Tooltip
              contentStyle={{
                backgroundColor: 'rgba(15, 23, 42, 0.95)',
                borderRadius: '12px',
                border: '1px solid rgba(255,255,255,0.15)',
                color: '#fff',
                fontSize: '12px'
              }}
              formatter={(val) => [`${val}%`, '核心 PCE 同比']}
            />
            <ReferenceLine y={2.0} stroke="#ef4444" strokeDasharray="4 4" label={{ value: 'FED 2.0% 目标线', fill: '#ef4444', fontSize: 10, position: 'top' }} />
            <Area type="monotone" dataKey="corePceYoY" stroke="#38bdf8" strokeWidth={2.5} fillOpacity={1} fill="url(#pceGradient)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="p-2.5 rounded-xl bg-secondary/50 border border-border/50 text-[11px] text-muted-foreground flex items-center justify-between">
        <span className="flex items-center">
          <Info className="w-3.5 h-3.5 mr-1.5 text-primary shrink-0" />
          PCE 为美联储决策核心锚，最新核心 PCE 同比为 {latest.corePceYoY}%
        </span>
        <span className="font-bold text-foreground shrink-0 ml-2">发布周期: 每月一次</span>
      </div>
    </div>
  );
}
