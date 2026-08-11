import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronUp, ArrowRight, ShieldAlert, Zap, CheckCircle2, XCircle, Clock } from 'lucide-react';
import { formatPrice } from '../../utils/format';

export function SignalCard({ signal }) {
  const [expanded, setExpanded] = useState(false);
  const navigate = useNavigate();
  const isBuy = signal.type === 'BUY';
  const cycle = signal.cyclePerformance;

  return (
    <div className="bg-card border border-border rounded-xl p-4 transition-all hover:border-primary/50 shadow-sm space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center font-bold text-xs ${
              isBuy ? 'bg-stock-up/10 text-stock-up' : 'bg-stock-down/10 text-stock-down'
            }`}
          >
            <Zap className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-sm text-foreground">{signal.stockName || '股票'}</span>
              <span className="font-numeric text-xs text-muted-foreground">{signal.symbol || signal.code}</span>
            </div>
            <span className="text-xs text-muted-foreground">{signal.strategyName}</span>
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="text-right">
            <span
              className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold ${
                isBuy ? 'bg-stock-up/15 text-stock-up' : 'bg-stock-down/15 text-stock-down'
              }`}
            >
              {isBuy ? '买入信号' : '卖出信号'}
            </span>
            <div className="text-[11px] text-muted-foreground mt-0.5 font-numeric">
              置信度 {signal.confidence || 85}%
            </div>
          </div>

          <button
            onClick={() => setExpanded(!expanded)}
            className="p-1 rounded-lg hover:bg-secondary text-muted-foreground transition-colors"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* DDE 专属指标徽章栏 */}
      {(signal.code === 'DDE_RED' || (signal.redDays && signal.redDays > 0) || signal.controlRating || signal.ddx5d !== undefined) && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] pt-1 border-t border-border/40">
          {(signal.redDays && signal.redDays > 0) ? (
            <span className="px-2 py-0.5 rounded-full font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">
              🔥 DDE 连红 {signal.redDays} 天
            </span>
          ) : null}
          {signal.ddx5d !== undefined && (
            <span className="px-2 py-0.5 rounded-full font-bold font-numeric bg-primary/10 text-primary border border-primary/20">
              5日 DDX: {signal.ddx5d >= 0 ? `+${signal.ddx5d}` : signal.ddx5d}%
            </span>
          )}
          {signal.controlRating && (
            <span className={`px-2 py-0.5 rounded-full font-bold border ${
              signal.controlRating === '高度控盘' ? 'bg-purple-500/15 text-purple-400 border-purple-500/30' :
              signal.controlRating === '主力建仓' ? 'bg-rose-500/15 text-rose-400 border-rose-500/30' :
              signal.controlRating === '震荡洗盘' ? 'bg-amber-500/15 text-amber-400 border-amber-500/30' :
              signal.controlRating === '主力出货' ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30' :
              'bg-secondary text-muted-foreground border-border'
            }`}>
              {signal.controlRating}
            </span>
          )}
        </div>
      )}

      {/* 触发价格与日期 */}
      <div className="flex items-center justify-between text-xs pt-1 border-t border-border/40 font-numeric text-muted-foreground">
        <span>触发日期：{signal.date}</span>
        <span>触发价格：<strong className="text-foreground font-bold">{formatPrice(signal.price)}</strong></span>
      </div>

      {/* 从【买入到卖出】或【卖出到买入】的闭环周期回测分析 */}
      {cycle && (
        <div className="p-2.5 rounded-lg bg-secondary/40 border border-border/50 space-y-1 font-numeric text-xs">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              {cycle.isClosed ? (
                cycle.isSuccess ? (
                  <span className="flex items-center text-stock-up font-bold">
                    <CheckCircle2 className="w-4 h-4 mr-1 text-stock-up" />
                    完整交易闭环成功
                  </span>
                ) : (
                  <span className="flex items-center text-stock-down font-bold">
                    <XCircle className="w-4 h-4 mr-1 text-stock-down" />
                    闭环未能盈利
                  </span>
                )
              ) : (
                <span className="flex items-center text-amber-500 font-bold">
                  <Clock className="w-4 h-4 mr-1 text-amber-500" />
                  {isBuy ? '持股周期进行中' : '规避周期进行中'}
                </span>
              )}
            </div>

            <div className="flex items-center space-x-2">
              <span className="text-muted-foreground">
                {cycle.isClosed ? `对冲平仓价: ${formatPrice(cycle.endPrice)}` : `最新现价: ${formatPrice(cycle.endPrice)}`}
              </span>
              <span className={`font-bold px-2 py-0.5 rounded ${cycle.changePct >= 0 ? 'bg-stock-up/10 text-stock-up' : 'bg-stock-down/10 text-stock-down'}`}>
                {cycle.changePct >= 0 ? `+${cycle.changePct}%` : `${cycle.changePct}%`}
              </span>
            </div>
          </div>

          <p className="text-[11px] text-muted-foreground pt-0.5">
            {cycle.isClosed ? (
              isBuy 
                ? `周期回顾：在 ${signal.date} (￥${formatPrice(signal.price)}) 触发买入 ➔ 在 ${cycle.endDate} (￥${formatPrice(cycle.endPrice)}) 触发卖出离场，历时 ${cycle.days} 个交易日，波段收益 ${cycle.changePct}%。`
                : `周期回顾：在 ${signal.date} (￥${formatPrice(signal.price)}) 触发卖出 ➔ 在 ${cycle.endDate} (￥${formatPrice(cycle.endPrice)}) 触发重新买入，历时 ${cycle.days} 个交易日，避险波段 ${cycle.changePct}%。`
            ) : (
              isBuy
                ? `周期回顾：在 ${signal.date} (￥${formatPrice(signal.price)}) 触发买入 ➔ 截至 ${cycle.endDate} 实时盘面 (￥${formatPrice(cycle.endPrice)})，已持续持股 ${cycle.days} 个交易日，当前浮盈 ${cycle.changePct}%。`
                : `周期回顾：在 ${signal.date} (￥${formatPrice(signal.price)}) 触发卖出 ➔ 截至 ${cycle.endDate} 实时盘面 (￥${formatPrice(cycle.endPrice)})，已规避 ${cycle.days} 个交易日，当前变动 ${cycle.changePct}%。`
            )}
          </p>
        </div>
      )}

      {/* 展开的信号详细说明 */}
      {expanded && (
        <div className="pt-3 border-t border-border/60 text-xs space-y-3 bg-secondary/30 p-3 rounded-lg animate-in fade-in duration-200">
          <div className="flex items-start space-x-2">
            <ShieldAlert className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-foreground leading-relaxed">{signal.reason}</p>
          </div>

          <div className="flex justify-end pt-1">
            <button
              onClick={() => navigate(`/stock/${signal.symbol || signal.code}`)}
              className="flex items-center text-xs font-semibold text-primary hover:underline"
            >
              查看个股 K 线闭环图表
              <ArrowRight className="w-3.5 h-3.5 ml-1" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
