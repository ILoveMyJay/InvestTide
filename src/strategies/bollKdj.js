import { calcBOLL, calcKDJ } from '../utils/indicators';

export function detectBollKdjSignals(klineData) {
  const { upper, lower } = calcBOLL(klineData);
  const { k, d, j } = calcKDJ(klineData);
  const signals = [];

  for (let i = 20; i < klineData.length; i++) {
    const item = klineData[i];
    const lowPrice = item.low;
    const highPrice = item.high;

    // 买入条件: 触及/下穿布林带下轨 + KDJ的K上穿D且J<20(超卖)
    const touchLower = lowPrice <= (lower[i] || 0);
    const kdjBuyCross = (k[i - 1] < d[i - 1]) && (k[i] >= d[i]) && (j[i] < 30);

    if (touchLower && kdjBuyCross) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'BUY',
        strategyName: 'BOLL+KDJ 超卖触底',
        code: 'BOLL_KDJ',
        confidence: 90,
        reason: '股价下探布林下轨且 KDJ 低位(J<30)发生金叉，强反弹信号',
      });
    }

    // 卖出条件: 触及/上穿布林带上轨 + KDJ的K下穿D且J>80(超买)
    const touchUpper = highPrice >= (upper[i] || Infinity);
    const kdjSellCross = (k[i - 1] > d[i - 1]) && (k[i] <= d[i]) && (j[i] > 70);

    if (touchUpper && kdjSellCross) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'SELL',
        strategyName: 'BOLL+KDJ 超买见顶',
        code: 'BOLL_KDJ',
        confidence: 88,
        reason: '股价冲高触及布林上轨且 KDJ 高位(J>70)死叉，见顶回落',
      });
    }
  }

  return signals;
}
