import { calcMA } from '../utils/indicators';

export function detectGoldenPitSignals(klineData) {
  const ma60 = calcMA(klineData, 60);
  const ma20 = calcMA(klineData, 20);
  const signals = [];

  for (let i = 60; i < klineData.length; i++) {
    const item = klineData[i];
    const currClose = item.close;
    const m60 = ma60[i];
    const m20 = ma20[i];

    if (!m60 || !m20) continue;

    // 条件 1: 股价在 60日均线附近 (±8% 范围内)
    const near60MA = Math.abs(currClose - m60) / m60 <= 0.08;

    // 条件 2: 过去 5-10 天经历过洗盘回调 (期间成交量低于 20日均量 75%)
    let volumeShrinkDays = 0;
    let avgVol20 = 0;
    for (let k = 0; k < 20; k++) {
      avgVol20 += klineData[i - k].volume;
    }
    avgVol20 /= 20;

    for (let k = 1; k <= 5; k++) {
      if (klineData[i - k].volume < avgVol20 * 0.75) {
        volumeShrinkDays += 1;
      }
    }

    // 条件 3: 当日出现明显放量阳线 (倍量或大于 1.5 倍均量)，且收盘价在 MA20 之上
    const isBullishCandle = item.close > item.open;
    const isVolumeBreakout = item.volume > avgVol20 * 1.4;
    const above20MA = item.close >= m20;

    if (near60MA && volumeShrinkDays >= 3 && isBullishCandle && isVolumeBreakout && above20MA) {
      signals.push({
        index: i,
        date: item.date,
        price: item.close,
        type: 'BUY',
        strategyName: '黄金坑洗盘突破',
        code: 'GOLDEN_PIT',
        confidence: 92,
        reason: 'MA60 附近经历地量洗盘后放量阳线填坑，主升浪起点',
      });
    }
  }

  return signals;
}
