import React from 'react';
import { Percent, TrendingDown, ShieldAlert, Sparkles } from 'lucide-react';

export function FedWatchProbabilityPanel({ fedWatchData }) {
  if (!fedWatchData) {
    return (
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-500">
              <Percent className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">美联储议息降息概率 (CME FedWatch)</h3>
              <p className="text-[11px] text-muted-foreground">暂无 7x24 动态衍生品预测数据</p>
            </div>
          </div>
        </div>
        <div className="p-6 text-center text-xs text-muted-foreground">
          暂无 CME FedWatch 利率概率预测数据
        </div>
      </div>
    );
  }

  const data = fedWatchData;

  return (
    <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-xl bg-amber-500/15 flex items-center justify-center text-amber-500">
            <Percent className="w-4.5 h-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">美联储议息降息概率 (CME FedWatch)</h3>
            <p className="text-[11px] text-muted-foreground">下一次 FOMC 会议窗口: {data.meetingDate}</p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-500 border border-amber-500/30">
          7x24 动态衍生品预测
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {/* 降息 25BP */}
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3 text-center space-y-1">
          <span className="text-[11px] text-emerald-400 font-semibold block flex items-center justify-center">
            <TrendingDown className="w-3.5 h-3.5 mr-1" />
            降息 25BP
          </span>
          <span className="text-xl font-bold font-mono text-emerald-400 block">
            {data.cut25bp}%
          </span>
          <span className="text-[10px] text-muted-foreground block">主流基准预期</span>
        </div>

        {/* 降息 50BP */}
        <div className="rounded-xl bg-primary/10 border border-primary/30 p-3 text-center space-y-1">
          <span className="text-[11px] text-primary font-semibold block">激进降息 50BP</span>
          <span className="text-xl font-bold font-mono text-primary block">
            {data.cut50bp}%
          </span>
          <span className="text-[10px] text-muted-foreground block">衰退对冲概率</span>
        </div>

        {/* 按兵不动 */}
        <div className="rounded-xl bg-secondary/60 border border-border/60 p-3 text-center space-y-1">
          <span className="text-[11px] text-muted-foreground font-semibold block">按兵不动 (0BP)</span>
          <span className="text-xl font-bold font-mono text-foreground block">
            {data.holdRate}%
          </span>
          <span className="text-[10px] text-muted-foreground block">维持当前利率</span>
        </div>
      </div>

      <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/15 text-xs text-foreground space-y-1">
        <div className="flex items-center text-amber-500 font-bold text-[11px] uppercase tracking-wider">
          <Sparkles className="w-3.5 h-3.5 mr-1" />
          CME 期货概率视角
        </div>
        <p className="text-muted-foreground text-xs leading-relaxed">
          {data.comment}
        </p>
      </div>
    </div>
  );
}
