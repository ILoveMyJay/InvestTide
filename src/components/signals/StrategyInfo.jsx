import React from 'react';

export function StrategyInfo() {
  const cards = [
    {
      title: 'DDE 连续飘红 (DDX>0)',
      tag: '主力动向',
      desc: '主力大单连续 3~5 个交易日持续净买入，DDX 柱体持续呈红色上升趋势，配合主力控盘评级识别机构吸筹与主升浪形态。',
      target: '适用于寻找机构资金悄然建仓拉升的强势个股，在散户未觉察时早一步介入。',
    },
    {
      title: '神奇九转 (TD9)',
      tag: '反转策略',
      desc: '由 Tom DeMark 发明，通过连续 9 根 K 线收盘价突破前 4 根 K 线的价格，识别多空动能极值与高低衰竭点。',
      target: '适用于震荡盘整或单边行情末期，提供逆势抄底/逃顶参考。',
    },
    {
      title: '黄金坑洗盘',
      tag: '突破策略',
      desc: '主力资金在拉升前借助利空砸盘挖坑清洗浮筹，坑底成交量极度萎缩，填坑时伴随倍量阳线放量突破。',
      target: '适用于牛市初期或震荡市中强势股洗盘，成功率与胜率极高。',
    },
    {
      title: 'MACD 交叉与背离',
      tag: '趋势/动量',
      desc: '利用快慢指数移动平均线 (DIF 与 DEA) 的金叉死叉判定中短期趋势，配合价格与 MACD 柱体的底/顶背离确认反转。',
      target: '适用于中长线趋势追踪，零轴上方的金叉为强买入信号。',
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-4">
      {cards.map((c, i) => (
        <div key={i} className="bg-card border border-border rounded-xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-sm text-foreground">{c.title}</h4>
            <span className="px-2 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-semibold">
              {c.tag}
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">{c.desc}</p>
          <div className="text-[11px] text-foreground font-medium pt-1 border-t border-border/40">
            🎯 {c.target}
          </div>
        </div>
      ))}
    </div>
  );
}
