import { calcMACD } from '../utils/indicators';

export function detectMACDSignals(klineData) {
  const { dif, dea } = calcMACD(klineData);
  const signals = [];

  for (let i = 1; i < klineData.length; i++) {
    const prevDif = dif[i - 1];
    const prevDea = dea[i - 1];
    const currDif = dif[i];
    const currDea = dea[i];
    const item = klineData[i];

    // 金叉: DIF 上穿 DEA
    if (prevDif < prevDea && currDif >= currDea) {
      const isAboveZero = currDif > 0;
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'BUY',
        strategyName: 'MACD 金叉',
        code: 'MACD',
        confidence: isAboveZero ? 85 : 70,
        reason: isAboveZero ? '零轴上方强金叉，多头动能强劲' : '零轴下方超跌金叉反弹',
      });
    }
    // 死叉: DIF 下穿 DEA
    else if (prevDif > prevDea && currDif <= currDea) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'SELL',
        strategyName: 'MACD 死叉',
        code: 'MACD',
        confidence: 75,
        reason: 'DIF 下穿 DEA 趋势转弱，注意避险',
      });
    }
  }

  return signals;
}
