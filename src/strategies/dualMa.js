import { calcMA } from '../utils/indicators';

export function detectDualMASignals(klineData) {
  const ma5 = calcMA(klineData, 5);
  const ma20 = calcMA(klineData, 20);
  const signals = [];

  for (let i = 20; i < klineData.length; i++) {
    const prev5 = ma5[i - 1];
    const prev20 = ma20[i - 1];
    const curr5 = ma5[i];
    const curr20 = ma20[i];
    const item = klineData[i];

    if (prev5 !== null && prev20 !== null && curr5 !== null && curr20 !== null) {
      // 5日均线上穿20日均线 (金叉)
      if (prev5 < prev20 && curr5 >= curr20) {
        signals.push({
          index: i,
          date: item.date,
          price: item.close,
          type: 'BUY',
          strategyName: '双均线金叉 (MA5/20)',
          code: 'DUAL_MA',
          confidence: 78,
          reason: '5日均线上穿20日均线，短期买盘推升趋势转强',
        });
      }
      // 5日均线下穿20日均线 (死叉)
      else if (prev5 > prev20 && curr5 <= curr20) {
        signals.push({
          index: i,
          date: item.date,
          price: item.close,
          type: 'SELL',
          strategyName: '双均线死叉 (MA5/20)',
          code: 'DUAL_MA',
          confidence: 76,
          reason: '5日均线下穿20日均线，短期走弱，注意破位',
        });
      }
    }
  }

  return signals;
}
