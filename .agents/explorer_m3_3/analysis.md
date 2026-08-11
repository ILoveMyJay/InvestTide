# DDE 连续飘红选股信号与 `Signals.jsx` 策略扫描器设计规范

## 1. `Signals.jsx` 当前结构与 `src/strategies/` 策略注册机制分析

### 1.1 `Signals.jsx` 当前页面结构与执行流程

`Signals.jsx` 是 StockScope 智能终端的策略信号扫描主页，其核心逻辑如下：

1. **状态管理**：
   - `activeStrategy`: 当前选中的策略 ID（默认为 `'ALL'`，支持 `'TD9'`, `'GOLDEN_PIT'`, `'MACD'`, `'BOLL_KDJ'`, `'DUAL_MA'`）。
   - `signals`: 存储所有已扫描股票在近 30 天内触发的策略信号数组。
   - `loading`: 异步扫描状态标识。
   - `watchlistItems`: 通过 `useWatchlist()` 获取的用户自选股列表。

2. **数据拉取与扫描并发控制 (`computeSignals`)**：
   - **扫描标的池选择**：若用户自选股非空，100% 扫描用户自选股；若自选股为空，兜底扫描热门龙头股（如 `兆易创新 603986`, `贵州茅台 600519`, `宁德时代 300750`）。
   - **批处理并发控制**：设定 `BATCH_SIZE = 5`，分批次通过 `fetchWithRetry('/api/kline?secid=${secid}&klt=101&lmt=120')` 异步获取 K 线数据。
   - **策略计算**：对每只股票调用 `runAllStrategies(klines)` 得到信号数组，并补充 `stockName` 与 `symbol` 标签。
   - **排序**：按触发日期与时间戳由新到旧倒序排列。

3. **UI 渲染**：
   - **顶栏概览**：展示“看涨/买入信号”与“看跌/卖出信号”数量统计，提供手动重新扫描按钮。
   - **策略 Tab 选项卡**：遍历 `STRATEGIES_META` 渲染单选 Tab 按钮。
   - **信号列表**：网格布局 (`grid-cols-1 md:grid-cols-2`) 渲染 `SignalCard` 组件，支持折叠展开查看策略原因与回测闭环表现 (`cyclePerformance`)。
   - **策略原理**：底部 `StrategyInfo` 组件展示各项策略的核心原理与适用场景。

### 1.2 `src/strategies/` 策略注册与闭环收益率计算机制

策略系统采用模块化集中注册模式：

1. **策略元数据配置 (`src/strategies/index.js`)**：
   ```javascript
   export const STRATEGIES_META = [
     { id: 'ALL', name: '全部策略', desc: '综合包含所有精选信号规则' },
     { id: 'TD9', name: '神奇九转 (TD9)', desc: 'Tom DeMark 经典趋势耗尽拐点判断' },
     { id: 'GOLDEN_PIT', name: '黄金坑洗盘', desc: '地量洗盘后倍量阳线填坑反弹' },
     { id: 'MACD', name: 'MACD 交叉', desc: '经典双均线差值金叉死叉' },
     { id: 'BOLL_KDJ', name: 'BOLL+KDJ 组合', desc: '轨道触底与动能超买超卖双重确认' },
     { id: 'DUAL_MA', name: '双均线交叉', desc: '5日与20日移动平均线交叉趋势' },
   ];
   ```

2. **策略执行器与周期闭环回测 (`runAllStrategies`)**：
   - **执行各个子策略**：分别调用 `detectMACDSignals`, `detectTD9Signals`, `detectBollKdjSignals`, `detectDualMASignals`, `detectGoldenPitSignals`。
   - **闭环匹配算法 (`cyclePerformance`)**：
     - 将所有信号按索引时间升序排列。
     - 对每个买入/卖出信号，在时间轴后续查找同策略反向信号（如 BUY ➔ SELL）。
     - 若成功配对，计算持有/规避天数 `days`、闭环收益率 `changePct` 及 `isSuccess` 判定。
     - 若尚无反向信号，按截至最新实时盘面 close 价格计算浮盈浮亏。
   - **时间窗口过滤**：仅保留近 30 天内触发的信号，并按日期由新到旧排序返回。

3. **子策略统一契约结构**：
   子策略检测函数（如 `detectMACDSignals`）必须返回包含以下字段的信号对象数组：
   ```typescript
   interface SignalItem {
     index: number;          // 在 K 线/DDE 时序中的索引
     date: string;           // YYYY-MM-DD
     price: number;          // 触发价格
     type: 'BUY' | 'SELL';   // 信号类型
     strategyName: string;   // 策略展示名称 (如 "DDE 连续 3 日飘红")
     code: string;           // 策略类型标识 (如 "DDE_RED")
     confidence: number;     // 置信度 (0-100)
     reason: string;         // 触发表因与量化指标解析
     // 附加 DDE 特有字段
     redDays?: number;       // 连续飘红天数
     ddx?: number;           // 当日 DDX
     ddx5d?: number;         // 5日累计 DDX
     mainRatio?: number;     // 主力占比 (%)
     controlRating?: string; // 控盘评级
   }
   ```

---

## 2. `src/strategies/ddeRed.js` DDE 连续飘红策略扫描器设计

### 2.1 业务与量化规则

- **定义**：DDE 大单净量 (DDX) 连续 3~5 个交易日大于 0 (柱体飘红)，代表主力机构超大单与大单持续净买入。
- **触发条件**：
  1. **买入信号 (BUY)**：
     - 当连续飘红天数 `continuousRedDays >= 3` 且 `<= 5`（或首次达到 3 天及以上）时触发。
     - 要求当日 `ddx > 0`。
  2. **离场/卖出信号 (SELL)**：
     - 前日 `continuousRedDays >= 3`，且当日 `ddx < 0`（主力转为大单净卖出/离场），触发 DDE 翻绿避险卖出信号。该卖出信号可与之前的买入信号在 `runAllStrategies` 中完美闭环配对！
- **置信度计算模型**：
  - 基础置信度：80%
  - 连红 5 天及以上：+10%
  - 5 日累计 DDX `ddx5d >= 2.5%`：+5%
  - 控盘评级为`高度控盘`或`主力建仓`：+5%
  - 封顶上限：95%

### 2.2 `src/strategies/ddeRed.js` 代码实现规范

```javascript
// src/strategies/ddeRed.js
import { calculateDdeSeries } from '../utils/dde';

/**
 * 检测 DDE 连续 3~5 日飘红策略信号
 * @param {Array<Object>} seriesData - 日线数据 (支持 K 线数据或 DDE 历史序列)
 * @returns {Array<Object>} 触发的信号列表
 */
export function detectDdeRedSignals(seriesData) {
  if (!Array.isArray(seriesData) || seriesData.length === 0) return [];

  // 如果传入的是原始 K 线，先自动增强计算 DDE 系列指标
  const ddeSeries = seriesData[0]?.ddx !== undefined 
    ? seriesData 
    : calculateDdeSeries(seriesData);

  const signals = [];

  for (let i = 1; i < ddeSeries.length; i++) {
    const prev = ddeSeries[i - 1];
    const curr = ddeSeries[i];

    const redDays = curr.continuousRedDays || 0;
    const ddx = curr.ddx || 0;
    const ddx5d = curr.ddx5d || 0;
    const mainRatio = curr.mainRatio || 0;
    const rating = curr.controlRating || curr.rating || '中性';

    // 1. 买入信号：连续飘红达到 3, 4, 5 天
    if (ddx > 0 && redDays >= 3) {
      // 避免重复触发：仅在从2天增至3天，或3增至4，4增至5时触发买入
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
    else if (prev.continuousRedDays >= 3 && ddx < 0) {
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
```

---

## 3. `Signals.jsx` 数据拉取、策略运行与 UI 渲染改造方案

### 3.1 数据拉取与集成方式

1. **DDE 数据接入 (`fetchWithRetry('/api/dde')`)**：
   在 `Signals.jsx` 的 `computeSignals` 中，不仅拉取 `/api/kline`，亦可并行拉取 `/api/dde?code=${stock.code}&days=60`。若 `/api/dde` 成功返回 DDE 历史序列 `history`（由 Cloudflare Edge API 提供 D1 存储或 东方财富 Live 降级接入），直接将其传给 `runAllStrategies(klines, ddeHistory)`。

2. **全市场 DDE 连续飘红榜单模式扩展**：
   在 `Signals.jsx` 顶栏增加“扫描范围”单选开关：
   - **模式 A（自选股池）**：针对自选股逐一扫描 60 天 K 线与 DDE 序列。
   - **模式 B（全市场 DDE 连续飘红 Top30）**：直接请求 `GET /api/dashboard?type=dde_signals&limit=30`，快速拉取全市场最强 DDE 连红标的！

### 3.2 策略注册与匹配整合

修改 `src/strategies/index.js`：
1. `STRATEGIES_META` 中添加：
   ```javascript
   { id: 'DDE_RED', name: 'DDE 连续飘红', desc: '主力大单连续 3~5 日净买入飘红 (DDX>0) 且主力高度控盘' }
   ```
2. 引入 `detectDdeRedSignals` 并融入 `runAllStrategies(klineData, ddeData)`：
   ```javascript
   const ddeSeries = ddeData && ddeData.length > 0 ? ddeData : calculateDdeSeries(klineData);
   const ddeRedSignals = detectDdeRedSignals(ddeSeries);
   
   const all = [
     ...macdSignals,
     ...td9Signals,
     ...bollKdjSignals,
     ...dualMaSignals,
     ...pitSignals,
     ...ddeRedSignals,
   ];
   ```

### 3.3 UI 渲染与指标标签提升

1. **`SignalCard.jsx` 针对 DDE 信号的特色指标增强**：
   当 `signal.code === 'DDE_RED'` 时，在卡片顶部或指标栏呈现专属视觉元素：
   - 🔥 **连红天数徽章**：`连续 {signal.redDays} 日飘红`
   - 📊 **5日累计 DDX 标签**：`5日 DDX: +{signal.ddx5d}%`
   - 🛡️ **控盘评级徽章**：`{signal.controlRating}` (高度控盘/主力建仓)

2. **`StrategyInfo.jsx` 策略卡片增加**：
   新增第 4 块策略原理解释卡片：
   ```javascript
   {
     title: 'DDE 连续飘红 (DDX>0)',
     tag: '主力动向',
     desc: '主力大单连续 3~5 个交易日持续净买入，DDX 柱体持续呈红色上升趋势，配合主力控盘评级识别机构吸筹与主升浪形态。',
     target: '适用于寻找机构资金悄然建仓拉升的强势个股，在散户未觉察时早一步介入。',
   }
   ```

---

## 4. 变动文件列表与代码修改指南

| 文件路径 | 变更类型 | 变更内容概要 |
|---|---|---|
| `src/strategies/ddeRed.js` | **新增** | 实现 `detectDdeRedSignals` 函数，计算连续 3~5 天 DDX > 0 飘红买入信号及转绿卖出信号。 |
| `src/strategies/index.js` | **修改** | 导出 `DDE_RED` 元数据到 `STRATEGIES_META`，在 `runAllStrategies` 中引入并整合 `detectDdeRedSignals`。 |
| `src/pages/Signals.jsx` | **修改** | 支持拉取 DDE 数据（自选股或 `/api/dashboard?type=dde_signals`），更新策略筛选 Tab。 |
| `src/components/signals/SignalCard.jsx` | **修改** | 针对 `DDE_RED` 信号添加连红天数、5日累计 DDX 及控盘评级专属 Badge。 |
| `src/components/signals/StrategyInfo.jsx` | **修改** | 添加 DDE 连续飘红策略原理解析卡片。 |

