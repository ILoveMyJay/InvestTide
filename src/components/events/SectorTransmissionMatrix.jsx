import React from 'react';
import { Network, ArrowRight, TrendingUp, ShieldCheck } from 'lucide-react';

export function SectorTransmissionMatrix({ eventTitle, benefitedSectors }) {
  if (!benefitedSectors || benefitedSectors.length === 0) {
    return (
      <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between border-b border-border/50 pb-3">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-500">
              <Network className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-foreground">产业链受力与直接受益传导矩阵</h3>
              <p className="text-[11px] text-muted-foreground">
                {eventTitle ? `当前事件: ${eventTitle}` : '传导链条：因子驱动 ➔ 产业链核心节点受力'}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            直接受力传导
          </span>
        </div>
        <div className="p-6 text-center text-xs text-muted-foreground">
          暂无相关受惠板块传导数据
        </div>
      </div>
    );
  }

  const sectors = benefitedSectors;

  return (
    <div className="rounded-2xl bg-card border border-border p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-3">
        <div className="flex items-center space-x-2">
          <div className="w-7 h-7 rounded-lg bg-emerald-500/15 flex items-center justify-center text-emerald-500">
            <Network className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-foreground">产业链受力与直接受益传导矩阵</h3>
            <p className="text-[11px] text-muted-foreground">传导链条：因子驱动 ➔ 产业链核心节点受力</p>
          </div>
        </div>
        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
          直接受力传导
        </span>
      </div>

      <div className="space-y-3">
        <div className="text-xs font-semibold text-muted-foreground flex items-center">
          <TrendingUp className="w-3.5 h-3.5 mr-1 text-stock-up" />
          受事件正向驱动强利好板块 (Positive Impact Sectors)
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          {sectors.map((sec, idx) => (
            <div
              key={sec}
              className="flex items-center justify-between p-2.5 rounded-xl bg-stock-up/10 border border-stock-up/25 text-xs font-bold text-foreground hover:bg-stock-up/15 transition-colors"
            >
              <span className="flex items-center truncate">
                <span className="w-5 h-5 rounded-full bg-stock-up/20 text-stock-up flex items-center justify-center text-[10px] mr-2 shrink-0">
                  {idx + 1}
                </span>
                <span className="truncate">{sec}</span>
              </span>
              <ArrowRight className="w-3.5 h-3.5 text-stock-up shrink-0 ml-1" />
            </div>
          ))}
        </div>
      </div>

      <div className="p-3 rounded-xl bg-secondary/50 border border-border/60 text-xs text-muted-foreground leading-relaxed flex items-start space-x-2">
        <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-[11px]">
          <span className="font-bold text-foreground">资金博弈提醒：</span>
          事件驱动通常最先拉动产业链弹性最大的“卖水人”板块（如光模块、芯片代工），后续向应用端推开。
        </p>
      </div>
    </div>
  );
}
