// 神奇九转 (TD Sequential) 核心算法
export function detectTD9Signals(klineData) {
  const signals = [];
  let buyCount = 0;
  let sellCount = 0;

  for (let i = 4; i < klineData.length; i++) {
    const currClose = klineData[i].close;
    const refClose = klineData[i - 4].close;
    const item = klineData[i];

    // 买入结构: 收盘价 < 4日前的收盘价
    if (currClose < refClose) {
      buyCount += 1;
      sellCount = 0;
      if (buyCount === 9) {
        signals.push({
          index: i,
          date: item.date,
          price: item.close,
          type: 'BUY',
          strategyName: '神奇九转 (TD9买点)',
          code: 'TD9',
          confidence: 88,
          reason: '连续9日收盘价下探前4日收盘价，空头动能耗尽，看涨反弹',
        });
        buyCount = 0;
      }
    }
    // 卖出结构: 收盘价 > 4日前的收盘价
    else if (currClose > refClose) {
      sellCount += 1;
      buyCount = 0;
      if (sellCount === 9) {
        signals.push({
          index: i,
          date: item.date,
          price: item.close,
          type: 'SELL',
          strategyName: '神奇九转 (TD9卖点)',
          code: 'TD9',
          confidence: 85,
          reason: '连续9日收盘价超越前4日收盘价，多头耗尽，见顶回落风险',
        });
        sellCount = 0;
      }
    } else {
      buyCount = 0;
      sellCount = 0;
    }
  }

  return signals;
}

// 仅当触发完整9转时，才输出该组 1 2 3 4 5 6 7 8 9 的 9 根 K 线序列标注
export function getCompletedTD9Sequence(klineData) {
  const finalMarks = [];
  let currentBuySeq = [];
  let currentSellSeq = [];

  for (let i = 4; i < klineData.length; i++) {
    const currClose = klineData[i].close;
    const refClose = klineData[i - 4].close;
    const item = klineData[i];

    if (currClose < refClose) {
      currentSellSeq = []; // 重置卖出计数
      const nextCount = currentBuySeq.length + 1;
      currentBuySeq.push({
        date: item.date,
        count: nextCount,
        type: 'BUY',
        price: item.low,
      });

      if (nextCount === 9) {
        // 成功到达 9 转！将这 9 根 K 线的 1~9 标注全部推入显示列表
        finalMarks.push(...currentBuySeq);
        currentBuySeq = [];
      }
    } else if (currClose > refClose) {
      currentBuySeq = []; // 重置买入计数
      const nextCount = currentSellSeq.length + 1;
      currentSellSeq.push({
        date: item.date,
        count: nextCount,
        type: 'SELL',
        price: item.high,
      });

      if (nextCount === 9) {
        // 成功到达 9 转！将这 9 根 K 线的 1~9 标注全部推入显示列表
        finalMarks.push(...currentSellSeq);
        currentSellSeq = [];
      }
    } else {
      currentBuySeq = [];
      currentSellSeq = [];
    }
  }

  return finalMarks;
}
