// src/utils/dde.js
// DDE 大单净量与主力资金计算核心模块

/**
 * 单笔订单金额分类 (>100w 超大单, 20-100w 大单, 4-20w 中单, <4w 小单)
 * @param {number} amount - 单笔成交金额 (元)
 * @returns {'super_large' | 'large' | 'medium' | 'small'}
 */
export function classifyOrder(amount) {
  const val = Math.abs(Number(amount) || 0);
  if (val >= 1000000) return 'super_large';
  if (val >= 200000) return 'large';
  if (val >= 40000) return 'medium';
  return 'small';
}

/**
 * 计算主力资金净流入 (元) = 超大单净额 + 大单净额
 * @param {number} superLargeNet
 * @param {number} largeNet
 * @returns {number}
 */
export function calculateMainFundInflow(superLargeNet = 0, largeNet = 0) {
  return (Number(superLargeNet) || 0) + (Number(largeNet) || 0);
}

/**
 * 计算散户资金净流入 (元) = 中单净额 + 小单净额
 * @param {number} mediumNet
 * @param {number} smallNet
 * @returns {number}
 */
export function calculateRetailFundInflow(mediumNet = 0, smallNet = 0) {
  return (Number(mediumNet) || 0) + (Number(smallNet) || 0);
}

/**
 * 计算主力资金净占比 (%) = (主力资金净流入 / 全天总成交额) * 100
 * @param {number} mainInflow
 * @param {number} totalTurnover
 * @returns {number}
 */
export function calculateMainNetRatio(mainInflow = 0, totalTurnover = 0) {
  const turnover = Number(totalTurnover) || 0;
  if (turnover <= 0) return 0;
  const ratio = ((Number(mainInflow) || 0) / turnover) * 100;
  return Number(ratio.toFixed(2));
}

/**
 * 计算 DDE 大单净量 (DDX, %)
 * DDX = ((超大单净额 + 大单净额) / 自由流通市值) * 100
 * @param {number} superLargeNet
 * @param {number} largeNet
 * @param {number} floatCapitalization - 自由流通市值 (元)
 * @returns {number}
 */
export function calculateDDX(superLargeNet = 0, largeNet = 0, floatCapitalization = 0) {
  const mainNet = (Number(superLargeNet) || 0) + (Number(largeNet) || 0);
  const floatCap = Number(floatCapitalization) || 0;
  if (floatCap <= 0) return 0;
  const ddx = (mainNet / floatCap) * 100;
  return Number(ddx.toFixed(3));
}

/**
 * 计算 涨跌动因 (DDY, %)
 * DDY = ((大单卖出笔数 - 大单买入笔数) / (自由流通总股本 / 10000)) * 100
 * @param {number} sellOrderCount
 * @param {number} buyOrderCount
 * @param {number} floatShares
 * @returns {number}
 */
export function calculateDDY(sellOrderCount = 0, buyOrderCount = 0, floatShares = 0) {
  const shares = Number(floatShares) || 0;
  if (shares <= 0) return 0;
  const diff = (Number(sellOrderCount) || 0) - (Number(buyOrderCount) || 0);
  const ddy = (diff / (shares / 10000)) * 100;
  return Number(ddy.toFixed(3));
}

/**
 * 计算 大单相对强度 (DDZ)
 * DDZ = ((超大单净额 + 0.5 * 大单净额) / 全天总成交额) * 100
 * @param {number} superLargeNet
 * @param {number} largeNet
 * @param {number} totalTurnover
 * @returns {number}
 */
export function calculateDDZ(superLargeNet = 0, largeNet = 0, totalTurnover = 0) {
  const turnover = Number(totalTurnover) || 0;
  if (turnover <= 0) return 0;
  const val = (Number(superLargeNet) || 0) + 0.5 * (Number(largeNet) || 0);
  const ddz = (val / turnover) * 100;
  return Number(ddz.toFixed(3));
}

/**
 * 主力控盘状态评级算法 (5-tier Control Rating - 多日滑动加权平滑版)
 * 评级包含: '高度控盘' | '主力建仓' | '震荡洗盘' | '主力出货' | '中性'
 * @param {Object} metrics
 * @param {number} metrics.ddx - 当日 DDX 净量
 * @param {number} metrics.mainNetRatio - 当日主力净占比 (%)
 * @param {number} metrics.changePct - 当日涨跌幅 (%)
 * @param {number} metrics.continuousRedDays - 连续飘红天数
 * @param {number} [metrics.ddx3d] - 3日累计 DDX
 * @param {number} [metrics.ddx5d] - 5日累计 DDX
 * @param {number} [metrics.redDays10d] - 10日内飘红天数
 * @returns {'高度控盘' | '主力建仓' | '震荡洗盘' | '主力出货' | '中性'}
 */
export function calculateControlRating({
  ddx = 0,
  mainNetRatio = 0,
  changePct = 0,
  continuousRedDays = 0,
  ddx3d = 0,
  ddx5d = 0,
  redDays10d = 0,
}) {
  const d = Number(ddx) || 0;
  const ratio = Number(mainNetRatio) || 0;
  const chg = Number(changePct) || 0;
  const redDays = Number(continuousRedDays) || 0;
  const d3 = Number(ddx3d) || (d * 1.8);
  const d5 = Number(ddx5d) || (d * 2.5);
  const red10 = Number(redDays10d) || (redDays >= 3 ? 6 : redDays);

  // 1. 震荡洗盘 (主力中短期持续大单净买入或当日逆势加仓，但股价受压下跌)
  if ((d > 0.1 || d3 > 0.5) && chg < -0.4) {
    return '震荡洗盘';
  }

  // 2. 高度控盘 (连续飘红>=3天且主力净占比稳定正向，或5日累计DDX突破2.0%且10日飘红过半)
  if ((redDays >= 3 && ratio > 3.0) || (d5 > 2.0 && red10 >= 6) || (d3 > 1.5 && redDays >= 2)) {
    return '高度控盘';
  }

  // 3. 主力建仓 (单日或近3日大单大幅净流入，股价稳健蓄势)
  if ((d > 0.3 && ratio > 3.0 && chg >= -0.4) || (d3 > 0.8 && d > 0 && chg > -1.0)) {
    return '主力建仓';
  }

  // 4. 主力出货 (5日累计持续大单净流出，或单日巨量大单出逃)
  if (d5 < -1.8 || (d < -0.4 && ratio < -4.0) || (d3 < -1.0 && chg < -1.5)) {
    return '主力出货';
  }

  // 5. 默认中性
  return '中性';
}

/**
 * 针对时序日线数据，计算连续飘红天数、多日累计 DDX 及控盘评级
 * @param {Array<Object>} dailyRecords - 按交易时间由远及近 (升序) 排列的日线数据
 * @returns {Array<Object>} 增强计算后的日线数据列表
 */
export function calculateDdeSeries(dailyRecords) {
  if (!Array.isArray(dailyRecords) || dailyRecords.length === 0) return [];

  const results = [];
  let continuousRedCount = 0;

  for (let i = 0; i < dailyRecords.length; i++) {
    const raw = dailyRecords[i] || {};
    const superLargeNet = Number(raw.superLargeNet ?? raw.super_large_amount ?? raw.f56 ?? 0);
    const largeNet = Number(raw.largeNet ?? raw.large_amount ?? raw.f55 ?? 0);
    const mediumNet = Number(raw.mediumNet ?? raw.medium_amount ?? raw.f54 ?? 0);
    const smallNet = Number(raw.smallNet ?? raw.small_amount ?? raw.f53 ?? 0);
    const close = Number(raw.close ?? raw.close_price ?? raw.f62 ?? 0);
    const changePct = Number(raw.changePct ?? raw.change_pct ?? raw.f63 ?? 0);

    const mainInflow = calculateMainFundInflow(superLargeNet, largeNet);
    const retailInflow = calculateRetailFundInflow(mediumNet, smallNet);

    let mainRatio = Number(raw.mainRatio ?? raw.main_net_ratio ?? raw.f57 ?? 0);
    let totalTurnover = Number(raw.totalTurnover ?? raw.total_turnover ?? 0);
    if (!totalTurnover && mainRatio !== 0 && mainInflow !== 0) {
      totalTurnover = Math.abs(mainInflow) / (Math.abs(mainRatio) / 100);
    }
    if (!mainRatio && totalTurnover > 0) {
      mainRatio = calculateMainNetRatio(mainInflow, totalTurnover);
    }

    // DDX 衍生逻辑
    let ddx = Number(raw.ddx ?? 0);
    if (!ddx) {
      if (raw.floatCapitalization && raw.floatCapitalization > 0) {
        ddx = calculateDDX(superLargeNet, largeNet, raw.floatCapitalization);
      } else if (mainRatio !== 0) {
        // 当缺失市值数据时，按主力占比折算 DDX (10% 占比 约对应 1.0% DDX)
        ddx = Number((mainRatio * 0.1).toFixed(3));
      }
    }

    // DDY 衍生逻辑
    let ddy = Number(raw.ddy ?? 0);
    if (!ddy && raw.sellOrderCount && raw.buyOrderCount && raw.floatShares) {
      ddy = calculateDDY(raw.sellOrderCount, raw.buyOrderCount, raw.floatShares);
    } else if (!ddy && ddx !== 0) {
      ddy = Number((ddx * 0.8).toFixed(3));
    }

    // DDZ 衍生逻辑
    let ddz = Number(raw.ddz ?? 0);
    if (!ddz && totalTurnover > 0) {
      ddz = calculateDDZ(superLargeNet, largeNet, totalTurnover);
    }

    // 连续飘红计数
    if (ddx > 0) {
      continuousRedCount += 1;
    } else {
      continuousRedCount = 0;
    }

    // 历史区间累计与飘红天数统计
    const prevItems = results.slice(Math.max(0, i - 9));
    const pastDDXList = [...prevItems.map(item => item.ddx), ddx];

    const ddx3d = Number(pastDDXList.slice(-3).reduce((sum, val) => sum + val, 0).toFixed(3));
    const ddx5d = Number(pastDDXList.slice(-5).reduce((sum, val) => sum + val, 0).toFixed(3));
    const ddx10d = Number(pastDDXList.slice(-10).reduce((sum, val) => sum + val, 0).toFixed(3));
    const redDays10d = pastDDXList.slice(-10).filter(val => val > 0).length;

    const rating = calculateControlRating({
      ddx,
      mainNetRatio: mainRatio,
      changePct,
      continuousRedDays: continuousRedCount,
      ddx3d,
      ddx5d,
      redDays10d,
    });

    results.push({
      date: raw.date || raw.trade_date || raw.f51 || '',
      tradeDate: raw.date || raw.trade_date || raw.f51 || '',
      symbol: raw.symbol || '',
      secid: raw.secid || '',
      close,
      changePct,
      superLargeNet,
      largeNet,
      mediumNet,
      smallNet,
      mainInflow,
      retailInflow,
      mainRatio,
      ddx,
      ddy,
      ddz,
      ddx3d,
      ddx5d,
      ddx10d,
      redDays10d,
      continuousRedDays: continuousRedCount,
      rating,
      controlRating: rating,
    });
  }

  return results;
}
