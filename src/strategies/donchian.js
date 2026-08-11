export function detectDonchianSignals(klineData, buyPeriod = 20, sellPeriod = 10) {
  const signals = [];

  for (let i = buyPeriod; i < klineData.length; i++) {
    const item = klineData[i];
    const prevItem = klineData[i - 1];

    // 过去 N 日最高价与最低价
    let highest = -Infinity;
    for (let k = 1; k <= buyPeriod; k++) {
      highest = Math.max(highest, klineData[i - k].high);
    }

    let lowest = Infinity;
    for (let k = 1; k <= sellPeriod; k++) {
      lowest = Math.min(lowest, klineData[i - k].low);
    }

    // 买入条件: 收盘突破 20 日最高点
    if (prevItem.close <= highest && item.close > highest) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'BUY',
        strategyName: '唐奇安通道突破 (20日新高)',
        code: 'DONCHIAN',
        confidence: 82,
        reason: '收盘价突破过去 20 日新高，顺势多头趋势确立',
      });
    }
    // 卖出条件: 收盘跌破 10 日最低点
    else if (prevItem.close >= lowest && item.close < lowest) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'SELL',
        strategyName: '唐奇安通道跌破 (10日新低)',
        code: 'DONCHIAN',
        confidence: 80,
        reason: '收盘价跌破过去 10 日新低，止损破位离场',
      });
    }
  }

  return signals;
}
