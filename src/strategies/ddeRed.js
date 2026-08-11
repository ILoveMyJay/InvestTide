// src/strategies/ddeRed.js
// DDE 连续 3~5 日飘红选股与策略扫描模块

import { calculateDdeSeries } from '../utils/dde.js';

/**
 * 检测 DDE 连续 3~5 日飘红策略信号
 * @param {Array<Object>} seriesData - 日线数据 (支持 K 线数据或 DDE 历史序列)
 * @returns {Array<Object>} 触发的信号列表
 */
export function detectDdeRedSignals(seriesData) {
  if (!Array.isArray(seriesData) || seriesData.length === 0) return [];

  const safeInput = seriesData.filter(Boolean);
  if (safeInput.length === 0) return [];

  // 如果传入的是原始 K 线，先自动增强计算 DDE 系列指标
  const rawSeries = (safeInput[0] && safeInput[0].ddx !== undefined)
    ? safeInput 
    : calculateDdeSeries(safeInput);

  const ddeSeries = (rawSeries || []).filter(Boolean);
  const signals = [];

  for (let i = 1; i < ddeSeries.length; i++) {
    const prev = ddeSeries[i - 1] || {};
    const curr = ddeSeries[i] || {};

    const redDays = curr.continuousRedDays || 0;
    const ddx = curr.ddx || 0;
    const ddx5d = curr.ddx5d || 0;
    const mainRatio = curr.mainRatio || 0;
    const rating = curr.controlRating || curr.rating || '中性';

    // 1. 买入信号：连续飘红达到 3, 4, 5 天
    if (ddx > 0 && redDays >= 3) {
      if (redDays === 3 || redDays === 4 || redDays === 5) {
        let confidence = 80;
        if (redDays >= 5) confidence += 10;
        if (ddx5d >= 2.5) confidence += 5;
        if (rating === '高度控盘' || rating === '主力建仓') confidence += 5;
        confidence = Math.min(95, confidence);

        signals.push({
          index: i,
          date: curr.date || curr.tradeDate,
          price: curr.close,
          type: 'BUY',
          strategyName: `DDE 连续 ${redDays} 日飘红`,
          code: 'DDE_RED',
          confidence,
          reason: `主力资金连续 ${redDays} 个交易日大单净买入 (DDX>0)，5日累计 DDX +${ddx5d}%，主力控盘评级【${rating}】，主力净占比 +${mainRatio}%。`,
          redDays,
          ddx,
          ddx5d,
          mainRatio,
          controlRating: rating,
        });
      }
    }

    // 2. 卖出/避险信号：前日连续飘红 >= 3 天，当日 DDX 转绿 (< 0)
    else if ((prev.continuousRedDays || 0) >= 3 && ddx < 0) {
      signals.push({
        index: i,
        date: curr.date || curr.tradeDate,
        price: curr.close,
        type: 'SELL',
        strategyName: 'DDE 翻绿离场',
        code: 'DDE_RED',
        confidence: 78,
        reason: `在连续 ${prev.continuousRedDays} 日大单飘红后，当日主力大单转为净流出 (DDX ${ddx}%)，短线注意获利减仓与避险。`,
        redDays: 0,
        ddx,
        ddx5d,
        mainRatio,
        controlRating: rating,
      });
    }
  }

  return signals;
}
