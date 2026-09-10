import React from 'react';
import { Flame, TrendingUp, RefreshCw, AlertTriangle, ShieldCheck, Globe } from 'lucide-react';

export function DdeDashboardPanel({ summary = {}, latestItem = {}, isAStock = true, market = 'SH' }) {
  if (!isAStock) {
    return (
      <div className="bg-card border border-border rounded-xl p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between border-b border-border/50 pb-2.5">
          <div className="flex items-center space-x-2">
            <Globe className="w-4 h-4 text-primary" />
            <span className="font-bold text-sm text-foreground">海外资产多维评估 ({market} 市场)</span>
          </div>
          <span className="text-xs px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 font-semibold">
            海外实时行情已接入
          </span>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed">
          当前标的为 {market} 市场资产。海外市场无国内 A 股特色的分笔大单 DDE 指标，系统已为您自动切换为【美股社交舆情雷达】与【宏观事件催化剂】进行全面基本面及资金情绪多维评估。
        </p>
      </div>
    );
  }

  const safeSummary = summary || {};
  const safeLatest = latestItem || {};

  const ddx = safeLatest.ddx ?? safeSummary.ddx ?? 0;
  const ddy = safeLatest.ddy ?? safeSummary.ddy ?? 0;
  const mainRatio = safeLatest.mainRatio ?? safeSummary.mainNetRatio ?? 0;
  const continuousRedDays = safeLatest.continuousRedDays ?? safeSummary.continuousRedDays ?? 0;
  const rating = safeLatest.controlRating || safeLatest.rating || safeSummary.controlRating || '中性';

  const superLargeNet = safeLatest.superLargeNet ?? safeSummary.superLargeNet ?? 0;
  const largeNet = safeLatest.largeNet ?? safeSummary.largeNet ?? 0;
  const mediumNet = safeLatest.mediumNet ?? safeSummary.mediumNet ?? 0;
  const smallNet = safeLatest.smallNet ?? safeSummary.smallNet ?? 0;

  const mainInflow = superLargeNet + largeNet;
  const retailInflow = mediumNet + smallNet;

  const formatMoney = (val) => {
    const num = Number(val) || 0;
    const abs = Math.abs(num);
    const sign = num > 0 ? '+' : num < 0 ? '-' : '';
    if (abs >= 100000000) return `${sign}${(abs / 100000000).toFixed(2)}亿`;
    return `${sign}${(abs / 10000).toFixed(1)}万`;
  };

  // 5 级主力控盘状态 Badge 样式与描述
  const getRatingBadge = (r) => {
    switch (r) {
      case '高度控盘':
        return {
          bg: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
          icon: <Flame className="w-4 h-4 mr-1 text-purple-400 fill-purple-400/30" />,
          desc: '主力筹码高度集中，连续大单锁仓净买入',
        };
      case '主力建仓':
        return {
          bg: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
          icon: <TrendingUp className="w-4 h-4 mr-1 text-rose-400" />,
          desc: '主力大单吸筹明显，中线资金开始稳步进场',
        };
      case '震荡洗盘':
        return {
          bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          icon: <RefreshCw className="w-4 h-4 mr-1 text-amber-400" />,
          desc: '主力逆势逆向净买入，洗盘打压借机收集筹码',
        };
      case '主力出货':
        return {
          bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          icon: <AlertTriangle className="w-4 h-4 mr-1 text-emerald-400" />,
          desc: '主力大单逢高派发出货，注意回撤风险',
        };
      default:
        return {
          bg: 'bg-secondary text-muted-foreground border-border',
          icon: <ShieldCheck className="w-4 h-4 mr-1" />,
          desc: '资金流向相对平衡，主力暂无明显动向',
        };
    }
  };

  const badgeStyle = getRatingBadge(rating);

  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-4 shadow-sm">
      {/* 头部：主力控盘评级 + 关键 DDE 指标 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
        <div className="flex items-center space-x-3">
          <span className="text-xs font-bold text-muted-foreground">主力控盘评级:</span>
          <div className={`flex items-center px-3 py-1 rounded-full border text-xs font-bold ${badgeStyle.bg}`}>
            {badgeStyle.icon}
            {rating}
          </div>
          {continuousRedDays > 0 && (
            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 text-xs font-bold">
              DDX 连红 {continuousRedDays} 天
            </span>
          )}
          <span className="text-[11px] text-muted-foreground hidden sm:inline">{badgeStyle.desc}</span>
        </div>

        {/* 关键数字 */}
        <div className="flex items-center space-x-4 text-xs font-numeric">
          <div>
            <span className="text-muted-foreground mr-1">DDX 大单净量:</span>
            <span className={`font-bold ${ddx >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {ddx > 0 ? `+${ddx}` : ddx}%
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">DDY 涨跌动因:</span>
            <span className={`font-bold ${ddy >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {ddy > 0 ? `+${ddy}` : ddy}%
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">主力净占比:</span>
            <span className={`font-bold ${mainRatio >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {mainRatio > 0 ? `+${mainRatio}` : mainRatio}%
            </span>
          </div>
        </div>
      </div>

      {/* 4 档单别分流卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>超大单 (&gt;100万)</span>
            <span className="text-[10px] bg-purple-500/10 text-purple-400 px-1 rounded">机构/主力</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${superLargeNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(superLargeNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>大单 (20-100万)</span>
            <span className="text-[10px] bg-rose-500/10 text-rose-400 px-1 rounded">游资/主力</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${largeNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(largeNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>中单 (4-20万)</span>
            <span className="text-[10px] bg-amber-500/10 text-amber-400 px-1 rounded">中户/大户</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${mediumNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(mediumNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>小单 (&lt;4万)</span>
            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-1 rounded">散户/散户</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${smallNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(smallNet)}
          </span>
        </div>
      </div>

      {/* 主力与散户资金占比进度条 */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-xs font-numeric">
          <span className="text-stock-up font-bold">主力资金 (超大单+大单): {formatMoney(mainInflow)}</span>
          <span className="text-stock-down font-bold">散户资金 (中单+小单): {formatMoney(retailInflow)}</span>
        </div>
        <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-secondary">
          <div
            className="bg-stock-up h-full transition-all"
            style={{
              width: `${Math.max(10, Math.min(90, 50 + (mainRatio > 50 ? 40 : mainRatio < -50 ? -40 : mainRatio * 0.8)))}%`,
            }}
          />
          <div className="bg-stock-down flex-1 h-full transition-all" />
        </div>
      </div>
    </div>
  );
}
