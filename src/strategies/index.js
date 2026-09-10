import { detectMACDSignals } from './macd';
import { detectTD9Signals } from './td9';
import { detectBollKdjSignals } from './bollKdj';
import { detectDualMASignals } from './dualMa';
import { detectGoldenPitSignals } from './goldenPit';
import { detectDdeRedSignals } from './ddeRed';

export { detectMACDSignals, detectTD9Signals, detectBollKdjSignals, detectDualMASignals, detectGoldenPitSignals, detectDdeRedSignals };

export const STRATEGIES_META = [
  { id: 'ALL', name: '全部策略', desc: '综合包含所有精选信号规则' },
  { id: 'DDE_RED', name: 'DDE 连续飘红', desc: '主力大单连续 3~5 日净买入飘红 (DDX>0) 且主力高度控盘' },
  { id: 'TD9', name: '神奇九转 (TD9)', desc: 'Tom DeMark 经典趋势耗尽拐点判断' },
  { id: 'GOLDEN_PIT', name: '黄金坑洗盘', desc: '地量洗盘后倍量阳线填坑反弹' },
  { id: 'MACD', name: 'MACD 交叉', desc: '经典双均线差值金叉死叉' },
  { id: 'BOLL_KDJ', name: 'BOLL+KDJ 组合', desc: '轨道触底与动能超买超卖双重确认' },
  { id: 'DUAL_MA', name: '双均线交叉', desc: '5日与20日移动平均线交叉趋势' },
];

export function runAllStrategies(klineData, daysWindow = 30) {
  if (!klineData || klineData.length < 20) return [];

  const macdSignals = detectMACDSignals(klineData);
  const td9Signals = detectTD9Signals(klineData);
  const bollKdjSignals = detectBollKdjSignals(klineData);
  const dualMaSignals = detectDualMASignals(klineData);
  const pitSignals = detectGoldenPitSignals(klineData);
  const ddeRedSignals = detectDdeRedSignals(klineData);

  const all = [
    ...macdSignals,
    ...td9Signals,
    ...bollKdjSignals,
    ...dualMaSignals,
    ...pitSignals,
    ...ddeRedSignals,
  ];

  // 按时间升序排序，方便进行【买入➔卖出】及【卖出➔买入】的同策略闭环生命周期配对
  all.sort((a, b) => a.index - b.index);

  const latestBar = klineData[klineData.length - 1];

  // 为每个策略信号计算从【买入到卖出】或【卖出到买入】的闭环完整收益率
  all.forEach((sig, idx) => {
    // 查找同策略下一个相反方向的平仓/反向信号（如：9转买 ➔ 9转卖，或 金叉买 ➔ 死叉卖）
    const nextMatching = all.slice(idx + 1).find(s => s.code === sig.code && s.type !== sig.type);

    if (nextMatching) {
      // 成功配对完整策略闭环周期 (如: 9转买 ➔ 9转卖)
      const days = nextMatching.index - sig.index;
      const startPrice = sig.price || klineData[sig.index].close;
      const endPrice = nextMatching.price || klineData[nextMatching.index].close;
      const changePct = Number((((endPrice - startPrice) / startPrice) * 100).toFixed(2));
      const isSuccess = sig.type === 'BUY' ? changePct > 0 : changePct < 0;

      sig.cyclePerformance = {
        isClosed: true,
        endDate: nextMatching.date,
        endPrice,
        days,
        changePct,
        isSuccess,
        exitSignalName: nextMatching.strategyName || (nextMatching.type === 'BUY' ? '买入信号' : '卖出信号'),
      };
    } else {
      // 尚无反向信号触发（处于持股或避险的最新周期中）
      const days = klineData.length - 1 - sig.index;
      const startPrice = sig.price || klineData[sig.index].close;
      const endPrice = latestBar.close;
      const changePct = Number((((endPrice - startPrice) / startPrice) * 100).toFixed(2));
      const isSuccess = sig.type === 'BUY' ? changePct > 0 : changePct < 0;

      sig.cyclePerformance = {
        isClosed: false,
        endDate: latestBar.date,
        endPrice,
        days,
        changePct,
        isSuccess,
        exitSignalName: '最新实时盘面',
      };
    }
  });

  // 重新按日期由新到旧排序展示
  all.sort((a, b) => b.index - a.index);

  // 仅保留指定时间窗口 (默认 30 天) 内触发的精选策略信号
  const windowDays = typeof daysWindow === 'number' ? daysWindow : 30;
  const cutoffMs = Date.now() - windowDays * 24 * 3600 * 1000;
  const recentSignals = all.filter(s => {
    const ts = s.date ? new Date(s.date).getTime() : 0;
    return ts >= cutoffMs;
  });

  return recentSignals;
}
