import type { FundFlowRecord, DdeRecord } from '../types';

// Default list of key A-share stocks to track for DDE persistence
const DEFAULT_SYMBOLS = [
  { symbol: '600519', secid: '1.600519' }, // 贵州茅台
  { symbol: '000001', secid: '0.000001' }, // 平安银行
  { symbol: '300750', secid: '0.300750' }, // 宁德时代
  { symbol: '601318', secid: '1.601318' }, // 中国平安
  { symbol: '002594', secid: '0.002594' }, // 比亚迪
  { symbol: '600036', secid: '1.600036' }, // 招商银行
  { symbol: '000858', secid: '0.000858' }, // 五粮液
  { symbol: '601899', secid: '1.601899' }, // 紫金矿业
  { symbol: '300059', secid: '0.300059' }, // 东方财富
  { symbol: '600276', secid: '1.600276' }, // 恒瑞医药
  { symbol: '601012', secid: '1.601012' }, // 隆基绿能
  { symbol: '603288', secid: '1.603288' }, // 海天味业
  { symbol: '002475', secid: '0.002475' }, // 立讯精密
  { symbol: '002714', secid: '0.002714' }, // 牧原股份
];

/** 控盘评级判定算法 */
function calculateControlRating(metrics: {
  ddx: number;
  mainNetRatio: number;
  changePct: number;
  continuousRedDays: number;
  ddx5d: number;
}): string {
  const { ddx, mainNetRatio, changePct, continuousRedDays, ddx5d } = metrics;
  if (ddx > 0 && changePct < -0.5) return '震荡洗盘';
  if ((continuousRedDays >= 3 && mainNetRatio > 10.0) || ddx5d > 3.0) return '高度控盘';
  if (ddx > 0.5 && mainNetRatio > 5.0 && changePct >= -0.5) return '主力建仓';
  if (ddx < -0.5 && mainNetRatio < -5.0) return '主力出货';
  return '中性';
}

/**
 * 从东方财富获取日线资金流与 DDE 控盘指标
 * @param days 查询最近天数 (默认 30 天)
 */
export async function fetchEastmoneyDde(
  days: number = 30
): Promise<{ flowRecords: FundFlowRecord[]; ddeRecords: DdeRecord[] }> {
  const flowRecords: FundFlowRecord[] = [];
  const ddeRecords: DdeRecord[] = [];

  const headers: HeadersInit = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    Referer: 'https://quote.eastmoney.com/',
  };

  for (const target of DEFAULT_SYMBOLS) {
    try {
      // 尝试获取个股实时盘口行情以获得自由流通股本 (f84) 与自由流通市值 (f85)
      let f84Shares = 0;
      let f85Cap = 0;
      try {
        const quoteUrl = `https://push2.eastmoney.com/api/qt/stock/get?secid=${target.secid}&fields=f84,f85`;
        const quoteResp = await fetch(quoteUrl, { headers });
        if (quoteResp.ok) {
          const quoteJson: any = await quoteResp.json();
          f84Shares = Number(quoteJson?.data?.f84) || 0;
          f85Cap = Number(quoteJson?.data?.f85) || 0;
        }
      } catch {
        // 忽略盘口接口异常，回退至 f85 / closePrice 或 0
      }

      const url = `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${target.secid}&klt=101&lmt=${days}&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65`;
      const resp = await fetch(url, { headers });

      if (!resp.ok) continue;

      const data: any = await resp.json();
      const klines: string[] = data?.data?.klines || [];
      if (!Array.isArray(klines) || klines.length === 0) continue;

      let continuousRedCount = 0;
      const historyDDX: number[] = [];

      for (let i = 0; i < klines.length; i++) {
        const parts = klines[i].split(',');
        const tradeDate = parts[0] || '';
        const mainNet = parseFloat(parts[1]) || 0;
        const smallNet = parseFloat(parts[2]) || 0;
        const mediumNet = parseFloat(parts[3]) || 0;
        const largeNet = parseFloat(parts[4]) || 0;
        const superLargeNet = parseFloat(parts[5]) || 0;
        const mainRatio = parseFloat(parts[6]) || 0;
        const closePrice = parseFloat(parts[11]) || 0;
        const changePct = parseFloat(parts[12]) || 0;

        const totalTurnover = mainRatio !== 0 && mainNet !== 0
          ? Math.abs(mainNet) / (Math.abs(mainRatio) / 100)
          : 0;

        const ddx = Number((mainRatio * 0.1).toFixed(3));
        const ddy = Number((ddx * 0.8).toFixed(3));
        const ddz = totalTurnover > 0 ? Number(((superLargeNet + 0.5 * largeNet) / totalTurnover * 100).toFixed(3)) : 0;

        // 计算真实自由流通股本 (优先使用 f84 自由流通股本，其次使用 f85 自由流通市值 / 收盘价)
        let floatShares = 0;
        if (f84Shares > 0) {
          floatShares = f84Shares;
        } else if (f85Cap > 0 && closePrice > 0) {
          floatShares = f85Cap / closePrice;
        }

        if (ddx > 0) {
          continuousRedCount += 1;
        } else {
          continuousRedCount = 0;
        }

        historyDDX.push(ddx);
        const past10 = historyDDX.slice(Math.max(0, historyDDX.length - 10));
        const ddx3d = Number(past10.slice(-3).reduce((sum, v) => sum + v, 0).toFixed(3));
        const ddx5d = Number(past10.slice(-5).reduce((sum, v) => sum + v, 0).toFixed(3));
        const ddx10d = Number(past10.reduce((sum, v) => sum + v, 0).toFixed(3));
        const redDays10d = past10.filter((v) => v > 0).length;

        const rating = calculateControlRating({
          ddx,
          mainNetRatio: mainRatio,
          changePct,
          continuousRedDays: continuousRedCount,
          ddx5d,
        });

        // 插入 fund_flow_daily 记录
        flowRecords.push({
          symbol: target.symbol,
          secid: target.secid,
          trade_date: tradeDate,
          super_large_inflow: superLargeNet > 0 ? superLargeNet : 0,
          super_large_outflow: superLargeNet < 0 ? Math.abs(superLargeNet) : 0,
          super_large_amount: superLargeNet,
          large_inflow: largeNet > 0 ? largeNet : 0,
          large_outflow: largeNet < 0 ? Math.abs(largeNet) : 0,
          large_amount: largeNet,
          medium_inflow: mediumNet > 0 ? mediumNet : 0,
          medium_outflow: mediumNet < 0 ? Math.abs(mediumNet) : 0,
          medium_amount: mediumNet,
          small_inflow: smallNet > 0 ? smallNet : 0,
          small_outflow: smallNet < 0 ? Math.abs(smallNet) : 0,
          small_amount: smallNet,
          main_inflow: mainNet,
          retail_inflow: mediumNet + smallNet,
          total_turnover: totalTurnover,
          main_net_ratio: mainRatio,
          close_price: closePrice,
          change_pct: changePct,
        });

        // 插入 dde_indicators 记录
        ddeRecords.push({
          symbol: target.symbol,
          secid: target.secid,
          trade_date: tradeDate,
          ddx,
          ddy,
          ddz,
          main_net_ratio: mainRatio,
          super_large_net: superLargeNet,
          large_net: largeNet,
          medium_net: mediumNet,
          small_net: smallNet,
          ddx_3d: ddx3d,
          ddx_5d: ddx5d,
          ddx_10d: ddx10d,
          red_days_10d: redDays10d,
          continuous_red_days: continuousRedCount,
          control_rating: rating,
          close_price: closePrice,
          change_pct: changePct,
          float_shares: floatShares,
        });
      }
    } catch (err: any) {
      console.warn(`[eastmoney-dde] 抓取标的 ${target.symbol} 失败:`, err.message);
    }
  }

  console.log(`[eastmoney-dde] 获取到 ${flowRecords.length} 条资金流记录, ${ddeRecords.length} 条 DDE 指标记录`);
  return { flowRecords, ddeRecords };
}
