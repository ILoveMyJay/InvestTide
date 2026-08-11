# StockScope M3 Exploration Analysis: StockDetail & KLineChart DDX Integration

## Executive Summary
This document provides the complete technical investigation and implementation specification for **Milestone 3 (Frontend UI Integration)** in StockScope. 
It details how to integrate the DDE Big Order Net Volume (DDX) indicator sub-pane into `KLineChart.jsx`, how to fetch and process `/api/dde` data in `StockDetail.jsx`, how to display the 4-tier fund order breakdown (超大单, 大单, 中单, 小单), and how to calculate/render the 4-tier main fund control status rating badge (`高度控盘`, `主力建仓`, `震荡洗盘`, `主力出货`).

---

## 1. KLineChart.jsx Architecture & DDX Indicator Sub-Pane

### 1.1 Current KLineChart Implementation
- **Library Version**: `klinecharts` `v9.8.11` (verified in `package.json`).
- **Chart Management**: Uses `init` and `dispose` from `klinecharts`.
- **Existing Panes**:
  - Candle Main Pane (OHLC + TD9 overlays + MA indicator)
  - Sub-pane 1: VOL (Volume, height 110px)
  - Sub-pane 2: MACD (height 130px)

### 1.2 Adding Custom DDX Indicator Sub-Pane
KLineCharts 9.8.11 supports registering custom indicators via `registerIndicator`.

```javascript
import { init, dispose, registerIndicator } from 'klinecharts';

// 注册 DDX 大单净量自定义指标
registerIndicator({
  name: 'DDX',
  shortName: 'DDX',
  calcParams: [],
  figures: [
    {
      key: 'ddx',
      title: 'DDX: ',
      type: 'bar',
      baseValue: 0,
      styles: (data) => {
        const val = data.current?.indicatorData?.ddx ?? data.current?.kLineData?.ddx ?? 0;
        return {
          color: val >= 0 ? '#e53e3e' : '#38a169', // 红涨 (飘红) / 绿跌 (飘绿)
        };
      },
    },
  ],
  calc: (kLineDataList) => {
    return kLineDataList.map((kLineData) => ({
      ddx: Number(kLineData.ddx || 0),
    }));
  },
});
```

### 1.3 Sub-Pane Mounting & Timeline Alignment
In `KLineChart.jsx` inside the chart initialization `useEffect`:

```javascript
// 添加主图 MA 均线
chart.createIndicator('MA', true, { id: 'candle_pane' });
// 添加副图 成交量 VOL
chart.createIndicator('VOL', false, { height: 90 });
// 添加副图 DDX 大单净量 (自动与 K 线时间轴对齐)
chart.createIndicator('DDX', false, { height: 100 });
// 添加副图 MACD
chart.createIndicator('MACD', false, { height: 110 });
```

In the data formatting step inside `useEffect([data])`:
```javascript
const formatted = list.map(item => ({
  timestamp: item.timestamp || (item.date ? new Date(item.date).getTime() : Date.now()),
  open: Number(item.open || 0),
  high: Number(item.high || 0),
  low: Number(item.low || 0),
  close: Number(item.close || 0),
  volume: Number(item.volume || 0),
  turnover: Number(item.amount || 0),
  ddx: Number(item.ddx || 0),
  ddy: Number(item.ddy || 0),
  ddz: Number(item.ddz || 0),
}));
```

**Why this guarantees strict timeline alignment:**
Because `DDX` is registered directly as a `klinecharts` indicator sub-pane, KLineCharts internally manages the shared x-axis data indices, canvas coordinate mapping, zoom/scroll events, and crosshair tooltip synchronization between the candle main pane and the DDX sub-pane with 100% zero-lag precision.

---

## 2. DDE API (`/api/dde?code=...`) Integration in `StockDetail.jsx`

### 2.1 Backend DDE API Endpoint Contract
- **Endpoint**: `GET /api/dde?code=${cleanCode}&days=150`
- **Response Format**:
```json
{
  "success": true,
  "source": "d1",
  "code": "600519",
  "secid": "1.600519",
  "summary": {
    "latestDate": "2026-08-11",
    "ddx": 0.42,
    "ddy": 0.35,
    "mainNetRatio": 8.5,
    "superLargeNet": 125000000,
    "largeNet": 45000000,
    "mediumNet": -30000000,
    "smallNet": -140000000,
    "continuousRedDays": 3,
    "controlRating": "高度控盘"
  },
  "history": [
    {
      "date": "2026-08-11",
      "tradeDate": "2026-08-11",
      "close": 1780.0,
      "changePct": 1.25,
      "ddx": 0.42,
      "ddy": 0.35,
      "ddz": 1.12,
      "superLargeNet": 125000000,
      "largeNet": 45000000,
      "mediumNet": -30000000,
      "smallNet": -140000000,
      "mainInflow": 170000000,
      "retailInflow": -170000000,
      "mainRatio": 8.5,
      "continuousRedDays": 3,
      "rating": "高度控盘",
      "controlRating": "高度控盘"
    }
  ]
}
```

### 2.2 Updating `src/services/api.js` Fallback Router
Add `/api/dde` fallback handling to `getDirectEastmoneyUrl` in `src/services/api.js`:
```javascript
if (pathname.startsWith('/api/dde')) {
  const rawCode = searchParams.get('code') || '600519';
  const secid = parseTicker(rawCode).eastmoneySecId;
  const lmt = searchParams.get('days') || '150';
  const fields1 = 'f1,f2,f3,f7';
  const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65';
  return `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=${lmt}&fields1=${fields1}&fields2=${fields2}`;
}
```

### 2.3 Data Merging in `StockDetail.jsx`
```javascript
const [ddeSummary, setDdeSummary] = useState(null);
const [ddeHistory, setDdeHistory] = useState([]);

const loadKlineAndFlow = async () => {
  setLoading(true);
  try {
    const [kJson, fJson, ddeJson] = await Promise.allSettled([
      fetchWithRetry(`/api/kline?secid=${secid}&klt=${period}&lmt=150`),
      fetchWithRetry(`/api/flow?secid=${secid}`),
      fetchWithRetry(`/api/dde?code=${cleanCode}&days=150`),
    ]);

    if (kJson.status === 'fulfilled') {
      const parsed = parseKlines(kJson.value);
      setKlineData(parsed.data || []);
    }

    if (fJson.status === 'fulfilled') {
      const parsedFlow = parseFundFlow(fJson.value);
      setFlowData(parsedFlow);
    }

    if (ddeJson.status === 'fulfilled' && ddeJson.value?.success) {
      setDdeSummary(ddeJson.value.summary || null);
      setDdeHistory(ddeJson.value.history || []);
    }
  } catch (e) {
    console.warn('Stock detail error:', e);
  } finally {
    setLoading(false);
  }
};

// 合并 DDE 历史指标到 K 线数组
const displayKlineData = useMemo(() => {
  if (!klineData || klineData.length === 0) return [];

  const ddeMap = new Map();
  (ddeHistory || []).forEach(item => {
    if (item.date) ddeMap.set(item.date, item);
  });

  return klineData.map(k => {
    const dde = ddeMap.get(k.date);
    return {
      ...k,
      ddx: dde ? dde.ddx : 0,
      ddy: dde ? dde.ddy : 0,
      ddz: dde ? dde.ddz : 0,
      superLargeNet: dde ? dde.superLargeNet : 0,
      largeNet: dde ? dde.largeNet : 0,
      mediumNet: dde ? dde.mediumNet : 0,
      smallNet: dde ? dde.smallNet : 0,
      mainRatio: dde ? dde.mainRatio : 0,
      controlRating: dde ? dde.controlRating || dde.rating : '中性',
    };
  });
}, [klineData, ddeHistory]);
```

---

## 3. Fund Flow Ratio Breakdown (Super-Large, Large, Medium, Small Orders)

### 3.1 Classification Rules (`src/utils/dde.js`)
- **超大单 (Super-Large)**: > 100万元 (`superLargeNet`)
- **大单 (Large)**: 20万元 ~ 100万元 (`largeNet`)
- **中单 (Medium)**: 4万元 ~ 20万元 (`mediumNet`)
- **小单 (Small)**: < 4万元 (`smallNet`)

### 3.2 Metrics Formulas
- **主力资金净额**: `mainInflow = superLargeNet + largeNet`
- **散户资金净额**: `retailInflow = mediumNet + smallNet`
- **主力资金占比 (%)**: `mainRatio = (mainInflow / totalTurnover) * 100`

### 3.3 UI Implementation Component: `DdeDashboardPanel.jsx`
Create a new component `src/components/stock/DdeDashboardPanel.jsx` to render right below the `KLineChart`:

```jsx
// src/components/stock/DdeDashboardPanel.jsx
import React from 'react';
import { Flame, TrendingUp, RefreshCw, AlertTriangle, ShieldCheck } from 'lucide-react';

export function DdeDashboardPanel({ summary = {}, latestItem = {} }) {
  const ddx = latestItem.ddx ?? summary.ddx ?? 0;
  const ddy = latestItem.ddy ?? summary.ddy ?? 0;
  const mainRatio = latestItem.mainRatio ?? summary.mainNetRatio ?? 0;
  const continuousRedDays = latestItem.continuousRedDays ?? summary.continuousRedDays ?? 0;
  const rating = latestItem.controlRating || latestItem.rating || summary.controlRating || '中性';

  const superLargeNet = latestItem.superLargeNet ?? summary.superLargeNet ?? 0;
  const largeNet = latestItem.largeNet ?? summary.largeNet ?? 0;
  const mediumNet = latestItem.mediumNet ?? summary.mediumNet ?? 0;
  const smallNet = latestItem.smallNet ?? summary.smallNet ?? 0;

  const mainInflow = superLargeNet + largeNet;
  const retailInflow = mediumNet + smallNet;

  const formatMoney = (val) => {
    const num = Number(val) || 0;
    const abs = Math.abs(num);
    const sign = num > 0 ? '+' : num < 0 ? '-' : '';
    if (abs >= 100000000) return `${sign}${(abs / 100000000).toFixed(2)}亿`;
    return `${sign}${(abs / 10000).toFixed(1)}万`;
  };

  // 4-tier Control Rating Badge Styling
  const getRatingBadge = (r) => {
    switch (r) {
      case '高度控盘':
        return {
          bg: 'bg-purple-500/15 text-purple-400 border-purple-500/30',
          icon: <Flame className="w-4 h-4 mr-1 text-purple-400 fill-purple-400/30" />,
          desc: '主力筹码高度集中，连续大单锁仓净买入',
        };
      case '主力建仓':
        return {
          bg: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
          icon: <TrendingUp className="w-4 h-4 mr-1 text-rose-400" />,
          desc: '主力大单吸筹明显，中线资金开始稳步进场',
        };
      case '震荡洗盘':
        return {
          bg: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
          icon: <RefreshCw className="w-4 h-4 mr-1 text-amber-400" />,
          desc: '主力逆势逆向净买入，洗盘打压借机收集筹码',
        };
      case '主力出货':
        return {
          bg: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
          icon: <AlertTriangle className="w-4 h-4 mr-1 text-emerald-400" />,
          desc: '主力大单逢高拉高派发，注意回撤风险',
        };
      default:
        return {
          bg: 'bg-secondary text-muted-foreground border-border',
          icon: <ShieldCheck className="w-4 h-4 mr-1" />,
          desc: '资金流向相对平衡，主力暂无明显动向',
        };
    }
  };

  const badgeStyle = getRatingBadge(rating);

  return (
    <div className="bg-card border border-border rounded-xl p-4 space-y-4 shadow-sm">
      {/* 头部：主力控盘评级 + 关键 DDE 指标 */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/50 pb-3">
        <div className="flex items-center space-x-3">
          <span className="text-xs font-bold text-muted-foreground">主力控盘评级:</span>
          <div className={`flex items-center px-3 py-1 rounded-full border text-xs font-bold ${badgeStyle.bg}`}>
            {badgeStyle.icon}
            {rating}
          </div>
          {continuousRedDays > 0 && (
            <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-400 text-xs font-bold">
              DDX 连红 {continuousRedDays} 天
            </span>
          )}
          <span className="text-[11px] text-muted-foreground hidden sm:inline">{badgeStyle.desc}</span>
        </div>

        {/* 关键数字 */}
        <div className="flex items-center space-x-4 text-xs font-numeric">
          <div>
            <span className="text-muted-foreground mr-1">DDX 大单净量:</span>
            <span className={`font-bold ${ddx >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {ddx > 0 ? `+${ddx}` : ddx}%
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">DDY 涨跌动因:</span>
            <span className={`font-bold ${ddy >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {ddy > 0 ? `+${ddy}` : ddy}%
            </span>
          </div>
          <div>
            <span className="text-muted-foreground mr-1">主力净占比:</span>
            <span className={`font-bold ${mainRatio >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
              {mainRatio > 0 ? `+${mainRatio}` : mainRatio}%
            </span>
          </div>
        </div>
      </div>

      {/* 4 档单别分流卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>超大单 (>100万)</span>
            <span className="text-[10px] bg-purple-500/10 text-purple-400 px-1 rounded">机构/主力</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${superLargeNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(superLargeNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>大单 (20-100万)</span>
            <span className="text-[10px] bg-rose-500/10 text-rose-400 px-1 rounded">游资/游资</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${largeNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(largeNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>中单 (4-20万)</span>
            <span className="text-[10px] bg-amber-500/10 text-amber-400 px-1 rounded">中户/大户</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${mediumNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(mediumNet)}
          </span>
        </div>

        <div className="p-3 rounded-lg bg-secondary/40 space-y-1">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>小单 (<4万)</span>
            <span className="text-[10px] bg-blue-500/10 text-blue-400 px-1 rounded">散户/散户</span>
          </div>
          <span className={`text-sm font-bold font-numeric block ${smallNet >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
            {formatMoney(smallNet)}
          </span>
        </div>
      </div>

      {/* 主力与散户资金占比柱 */}
      <div className="space-y-1.5 pt-1">
        <div className="flex items-center justify-between text-xs font-numeric">
          <span className="text-stock-up font-bold">主力资金 (超大单+大单): {formatMoney(mainInflow)}</span>
          <span className="text-stock-down font-bold">散户资金 (中单+小单): {formatMoney(retailInflow)}</span>
        </div>
        <div className="w-full h-2.5 rounded-full overflow-hidden flex bg-secondary">
          <div
            className="bg-stock-up h-full transition-all"
            style={{
              width: `${Math.max(10, Math.min(90, 50 + (mainRatio > 50 ? 40 : mainRatio < -50 ? -40 : mainRatio * 0.8)))}%`,
            }}
          />
          <div className="bg-stock-down flex-1 h-full transition-all" />
        </div>
      </div>
    </div>
  );
}
```

---

## 4. 4-Tier Control Status Rating Badge Logic & Integration

### 4.1 Rating Rules Matrix
| Rating Badge | Code Condition | Theme Style | User Guidance |
|--------------|----------------|-------------|---------------|
| **`高度控盘`** | `(redDays >= 3 && ratio > 10) \|\| d5 > 3.0` | Purple (`bg-purple-500/15 text-purple-400 border-purple-500/30`) | 主力筹码高度集中，锁仓明显 |
| **`主力建仓`** | `ddx > 0.5 && ratio > 5.0 && chg >= -0.5` | Red (`bg-rose-500/15 text-rose-400 border-rose-500/30`) | 主力大单吸筹，增力买入 |
| **`震荡洗盘`** | `ddx > 0 && chg < -0.5` | Amber (`bg-amber-500/15 text-amber-400 border-amber-500/30`) | 假跌洗盘，逆向收集 |
| **`主力出货`** | `ddx < -0.5 && ratio < -5.0` | Green (`bg-emerald-500/15 text-emerald-400 border-emerald-500/30`) | 大单出货派发，规避回调 |
| **`中性`** | Default | Gray (`bg-secondary text-muted-foreground border-border`) | 资金平衡，暂无强方向 |

### 4.2 Placement in `StockDetail.jsx`
Place `<DdeDashboardPanel summary={ddeSummary} latestItem={displayKlineData[displayKlineData.length - 1] || {}} />` immediately after `<KLineChart ... />` in `StockDetail.jsx`:

```jsx
{/* 个股 K 线图 (高度 600px) */}
<div className="bg-card border border-border rounded-xl p-4 space-y-4 shadow-sm">
  <div className="flex items-center justify-between border-b border-border/50 pb-3">
    ...
  </div>

  <KLineChart data={displayKlineData} period={period} signals={signals} height={600} />
</div>

{/* DDE 大单净量与主力资金看板 */}
<DdeDashboardPanel summary={ddeSummary} latestItem={displayKlineData[displayKlineData.length - 1] || {}} />
```

---

## 5. File Change Matrix & Actionable Spec

| Target File | Operation | Description |
|-------------|-----------|-------------|
| `src/components/charts/KLineChart.jsx` | Edit | Register `DDX` custom indicator via `registerIndicator`, add `chart.createIndicator('DDX', false, { height: 100 })`, and attach `ddx` in data mapping. |
| `src/services/api.js` | Edit | Add `/api/dde` endpoint mapping to `getDirectEastmoneyUrl` for seamless JSONP fallback. |
| `src/components/stock/DdeDashboardPanel.jsx` | Create | New component rendering control rating badge, 4-tier order breakdown cards, and fund flow ratio bar. |
| `src/pages/StockDetail.jsx` | Edit | Fetch `/api/dde`, merge DDE history array into `klineData`, and render `<DdeDashboardPanel />`. |
