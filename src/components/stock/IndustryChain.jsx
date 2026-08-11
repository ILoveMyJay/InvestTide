import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Layers } from 'lucide-react';

export function IndustryChain({ chain, currentCode }) {
  const navigate = useNavigate();

  if (!chain) return null;

  const renderSection = (title, list, subtitle) => (
    <div className="space-y-3 flex-1 bg-card border border-border rounded-xl p-4">
      <div className="flex items-center justify-between border-b border-border/50 pb-2">
        <h4 className="font-bold text-xs text-foreground uppercase tracking-wider">{title}</h4>
        <span className="text-[10px] text-muted-foreground">{subtitle}</span>
      </div>

      <div className="space-y-2.5">
        {list.map((node, idx) => {
          const isCurrent = node.code === currentCode;
          return (
            <div
              key={idx}
              onClick={() => node.code && navigate(`/stock/${node.code}`)}
              className={`p-3 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between ${
                isCurrent
                  ? 'bg-primary/10 border-primary text-primary font-bold shadow-md shadow-primary/10 ring-1 ring-primary animate-pulse-subtle'
                  : 'bg-secondary/40 border-border/60 hover:bg-secondary hover:border-primary/50 text-foreground'
              }`}
            >
              <div>
                <span className="font-bold block">{node.name}</span>
                <span className="text-[10px] opacity-75 font-numeric">{node.role} ({node.code})</span>
              </div>
              <ArrowRight className="w-3.5 h-3.5 opacity-50" />
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Layers className="w-4 h-4 text-primary" />
          <h3 className="font-bold text-sm text-foreground">产业链拓扑图谱</h3>
        </div>
        <span className="text-xs text-muted-foreground">点击节点可自由跨公司跳转分析</span>
      </div>

      <div className="flex flex-col md:flex-row items-stretch gap-4 relative">
        {renderSection('上游原材料/设备', chain.upstream || [], '供给侧输入')}
        <div className="hidden md:flex items-center justify-center text-muted-foreground/40">
          <ArrowRight className="w-6 h-6 stroke-[3]" />
        </div>
        {renderSection('中游核心制造/加工', chain.midstream || [], '本企业与同业')}
        <div className="hidden md:flex items-center justify-center text-muted-foreground/40">
          <ArrowRight className="w-6 h-6 stroke-[3]" />
        </div>
        {renderSection('下游应用/终端消费', chain.downstream || [], '需求侧终端')}
      </div>
    </div>
  );
}
