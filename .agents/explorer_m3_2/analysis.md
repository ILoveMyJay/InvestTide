# Analysis Report — Events.jsx Top20 主力爆买榜单集成方案

**版本**: v1.0  
**日期**: 2026-08-11  
**模块**: Frontend UI (`src/pages/Events.jsx` & `src/components/dashboard/MainFundLeaderboard.jsx`)  
**任务**: 针对 `Events.jsx` 进行结构调研，设计全市场主力爆买 Top20 榜单 (DDE 大单净量) 组件的接入架构、API 数据交互、表单/卡片布局与 Tailwind CSS 样式规范。

---

## 1. `Events.jsx` 现有结构分析

### 1.1 文件定位与页面组织
- **文件路径**: `src/pages/Events.jsx`
- **组件结构**: 顶层采用 3-Tab 标签页切换机制 (`PAGE_TABS`)：
  1. `events`: **重大事件** — 包含美国 PCE 核心通胀面板 (`PceTrackerPanel`)、CME 降息概率面板 (`FedWatchProbabilityPanel`)、韩国外资跟踪 (`KrxForeignFlowTracker`)、四大巨头 CapEx 图表/卡片、全球事件时间轴（支持分类筛选与 CRUD 弹窗 Modal）、重大财经日历表格。
  2. `news`: **7×24 实时快讯** — 渲染 `LiveFlashFeed` 滚动快讯流。
  3. `dashboard`: **看板数据** — 当前渲染科技巨头财报追踪 (`EarningsTracker`)，以及双列响应式网格包含中信期货持仓 (`FuturesPositioning`) 和宏观指标 (`MacroIndicators`)。

### 1.2 现状盲点与接入点
- **现状缺口**: 当前 `Events.jsx` 的 `dashboard` (看板数据) 选项卡中，尚未包含全市场主力资金爆买榜单与 DDE 实时排序。
- **目标接入位置**: 在 `Events.jsx` 的 `activeTab === 'dashboard'` 内容区最上方（或 `EarningsTracker` 之上/并行区），插入全新的 `MainFundLeaderboard` (主力爆买 Top20 榜单) 组件。

---

## 2. Top20 主力爆买榜单组件 (`MainFundLeaderboard.jsx`) 设计规约

### 2.1 组件位置与架构
- **新建组件文件**: `src/components/dashboard/MainFundLeaderboard.jsx`
- **设计原则**: 继承 StockScope 暗色极客风（Dark Capital Terminal），采用 Tailwind CSS 构建，符合高密度、高度可读的量化交易终端排版。

### 2.2 数据源与 API 接口契约
- **请求 API 端点**: `GET /api/dashboard?type=dde_top&limit=20`
- **前端 Service 调用**: `fetchDashboardData('dde_top', { limit: 20 })` （定义于 `src/services/api.js`）
- **返回 Response 结构**:
  ```ts
  interface DdeTopResponse {
    success: boolean;
    type: 'dde_top';
    count: number;
    data: {
      topBuying: Array<{
        code: string;               // 股票代码, e.g. "600519"
        symbol: string;             // 股票代码, e.g. "600519"
        name: string;               // 股票简称, e.g. "贵州茅台"
        secid: string;              // 东方财富 secid, e.g. "1.600519"
        price: number;              // 最新成交价, e.g. 1650.00
        changePercent: number;      // 当日涨跌幅 %, e.g. 2.15
        mainNetInflow: number;      // 主力资金净流入额 (元), e.g. 543210000 (超大单+大单)
        mainRatio: number;          // 主力资金净占比 %, e.g. 12.50
        ddx: number;                // DDE 大单净量 %, e.g. 1.250
        rating: string;             // 控盘状态评级, e.g. "高度控盘" | "主力建仓" | "震荡洗盘" | "主力出货" | "中性"
        continuousRedDays?: number; // 连续飘红天数, e.g. 3
        date?: string;              // 结算日期, e.g. "2026-08-11"
      }>;
    };
  }
  ```

---

## 3. UI 布局与 9 大核心列规约

### 3.1 9 大列定义 (Table Columns Specification)

| 序号 | 列名 | 字段映射 | 格式化与显示规则 | Tailwind CSS 样式标规 |
|---|---|---|---|---|
| 1 | **排名 (Rank)** | `index + 1` | Top 3 专属徽章 (🥇 `#1`, 🥈 `#2`, 🥉 `#3`), `#4`~`#20` 经典数字 | 🥇: `bg-amber-500/20 text-amber-400 border-amber-500/40`<br>🥈: `bg-slate-300/20 text-slate-300 border-slate-300/40`<br>🥉: `bg-amber-700/20 text-amber-600 border-amber-700/40` |
| 2 | **代码 (Ticker)** | `item.code` / `symbol` | 等宽单色代码框 | `font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20` |
| 3 | **名称 (Name)** | `item.name` | 股票中文简称，支持 Click 跳转至 `/stock/:code` | `font-semibold text-foreground hover:text-primary transition-colors cursor-pointer` |
| 4 | **最新价 (Price)** | `item.price` | `formatPrice(price, 2)` (如 `1,650.00`) | `font-bold font-numeric text-foreground` |
| 5 | **涨跌幅 (Change %)** | `item.changePercent` | `formatChange(changePercent)` (带 `+`/`-` 符号与箭头图标 `ArrowUpRight`/`ArrowDownRight`) | 涨: `bg-stock-up/10 text-stock-up border-stock-up/20`<br>跌: `bg-stock-down/10 text-stock-down border-stock-down/20` |
| 6 | **主力净买入 (Main Inflow)** | `item.mainNetInflow` | `formatAmount(mainNetInflow)` (如 `+5.43亿`) | 净流入: `text-stock-up font-bold font-numeric`<br>净流出: `text-stock-down font-bold font-numeric` |
| 7 | **主力净占比 (Main Ratio)** | `item.mainRatio` | `+12.50%` 或 `12.50%` | `font-numeric font-semibold text-foreground` |
| 8 | **DDX 净量 (DDX)** | `item.ddx` | `1.250%` (三位小数) | `font-numeric font-bold text-stock-up` |
| 9 | **控盘评级 (Rating)** | `item.rating` | 5 级动态彩色 Status Badge (`高度控盘` / `主力建仓` / `震荡洗盘` / `主力出货` / `中性`) | 高度控盘: `bg-rose-500/15 text-rose-400 border-rose-500/30`<br>主力建仓: `bg-emerald-500/15 text-emerald-400 border-emerald-500/30`<br>震荡洗盘: `bg-amber-500/15 text-amber-400 border-amber-500/30`<br>主力出货: `bg-blue-500/15 text-blue-400 border-blue-500/30`<br>中性: `bg-secondary text-muted-foreground border-border` |

### 3.2 表头交互与动态排序 (Sorting & Filtering)
- **支持排序列**: 排名、最新价、涨跌幅、主力净买入、主力净占比、DDX。
- **默认排序规则**: 按 `mainNetInflow`（主力净买入额）降序（Descending）。
- **交互逻辑**: 点击表头，切换排序方向 (Descending ↔ Ascending)，并高亮当前排序列图标 (`ArrowUpDown` / `ArrowUp` / `ArrowDown`)。
- **前台实时搜索**: 头部增加代码/名称实时搜索框 (`Search` icon)，快速筛选匹配标的。

### 3.3 异常与加载状态 (Fallback / Loading States)
- **加载状态 (Loading)**: 极客风 Spin Spinner + `"正在获取全市场主力爆买 Top20 榜单数据..."`。
- **空数据状态 (Empty)**: 当无数据时呈现 `"暂无主力爆买榜单数据，请检查网络或后端接口"`，并带手动重试按钮。
- **自动轮询/刷新**: 支持 30s 自动静默刷新 + 手动刷新按钮（刷新图标转动）。

---

## 4. 详细代码改动计划 (Implementation Code Spec)

### 4.1 新建组件文件 `src/components/dashboard/MainFundLeaderboard.jsx`
完整代码规范示例：
```jsx
import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Flame, RefreshCw, ArrowUpRight, ArrowDownRight, ArrowUpDown, 
  Search, ShieldCheck, ExternalLink, Sparkles 
} from 'lucide-react';
import { fetchDashboardData } from '../../services/api';
import { formatPrice, formatChange, formatAmount } from '../../utils/format';

const RATING_STYLES = {
  '高度控盘': 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  '主力建仓': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  '震荡洗盘': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  '主力出货': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  '中性': 'bg-secondary text-muted-foreground border-border/60',
};

export function MainFundLeaderboard() {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState('mainNetInflow');
  const [sortAsc, setSortAsc] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('dde_top', { limit: 20 });
      if (res && res.success && res.data && Array.isArray(res.data.topBuying)) {
        setList(res.data.topBuying);
      } else if (res && Array.isArray(res.topBuying)) {
        setList(res.topBuying);
      } else {
        setList([]);
      }
    } catch (err) {
      console.error('Failed to load dde_top data:', err);
      setError('获取主力爆买榜单失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredAndSortedList = useMemo(() => {
    let result = [...list];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(item => 
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.code && item.code.toLowerCase().includes(q)) ||
        (item.symbol && item.symbol.toLowerCase().includes(q))
      );
    }
    result.sort((a, b) => {
      let valA = a[sortField] ?? 0;
      let valB = b[sortField] ?? 0;
      if (typeof valA === 'string') valA = valA.localeCompare(valB);
      return sortAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });
    return result;
  }, [list, searchQuery, sortField, sortAsc]);

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-stock-up/15 flex items-center justify-center text-stock-up">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-lg font-bold text-foreground">主力爆买 Top20 榜单</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stock-up/15 text-stock-up border border-stock-up/30">
                DDE 大单净量实时追踪
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              全市场超大单及大单资金加速流入、控盘评级最高的标的排名
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="搜索代码 / 名称..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-secondary border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary w-40"
            />
          </div>
          {/* Refresh Button */}
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center px-3 py-1.5 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-xs font-medium text-muted-foreground transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Table Content */}
      {loading && list.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在拉取全市场主力爆买 Top20 榜单...</p>
          </div>
        </div>
      ) : error && list.length === 0 ? (
        <div className="text-center py-8 text-xs text-muted-foreground">{error}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground font-semibold bg-secondary/30">
                <th className="p-3 w-14 text-center">排名</th>
                <th className="p-3">代码 / 名称</th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground" onClick={() => handleSort('price')}>
                  最新价 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground" onClick={() => handleSort('changePercent')}>
                  涨跌幅 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground" onClick={() => handleSort('mainNetInflow')}>
                  主力净买入 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground" onClick={() => handleSort('mainRatio')}>
                  主力净占比 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground" onClick={() => handleSort('ddx')}>
                  DDX净量 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-center">主力控盘评级</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredAndSortedList.map((item, idx) => {
                const rank = idx + 1;
                const code = item.code || item.symbol;
                const isUp = (item.changePercent || 0) >= 0;
                const ratingBadge = RATING_STYLES[item.rating] || RATING_STYLES['中性'];

                return (
                  <tr
                    key={code || idx}
                    onClick={() => navigate(`/stock/${code}`)}
                    className="hover:bg-secondary/40 transition-colors cursor-pointer"
                  >
                    {/* Rank */}
                    <td className="p-3 text-center">
                      {rank === 1 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/40 text-xs">
                          🥇
                        </span>
                      ) : rank === 2 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300/20 text-slate-300 font-bold border border-slate-300/40 text-xs">
                          🥈
                        </span>
                      ) : rank === 3 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/20 text-amber-600 font-bold border border-amber-700/40 text-xs">
                          🥉
                        </span>
                      ) : (
                        <span className="font-mono text-muted-foreground font-semibold">#{rank}</span>
                      )}
                    </td>

                    {/* Ticker / Name */}
                    <td className="p-3">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                          {code}
                        </span>
                        <span className="font-semibold text-foreground hover:text-primary transition-colors">
                          {item.name || code}
                        </span>
                      </div>
                    </td>

                    {/* Price */}
                    <td className="p-3 text-right font-numeric font-bold text-foreground">
                      {formatPrice(item.price)}
                    </td>

                    {/* Change % */}
                    <td className="p-3 text-right">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded font-numeric font-bold ${
                        isUp ? 'bg-stock-up/10 text-stock-up' : 'bg-stock-down/10 text-stock-down'
                      }`}>
                        {isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                        {formatChange(item.changePercent)}
                      </span>
                    </td>

                    {/* Main Net Inflow */}
                    <td className="p-3 text-right font-numeric font-bold text-stock-up">
                      +{formatAmount(item.mainNetInflow)}
                    </td>

                    {/* Main Ratio */}
                    <td className="p-3 text-right font-numeric font-semibold text-foreground">
                      {item.mainRatio ? `${item.mainRatio.toFixed(2)}%` : '—'}
                    </td>

                    {/* DDX */}
                    <td className="p-3 text-right font-numeric font-bold text-stock-up">
                      {item.ddx ? `${item.ddx.toFixed(3)}%` : '—'}
                    </td>

                    {/* Rating Badge */}
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${ratingBadge}`}>
                        {item.rating || '高度控盘'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
```

### 4.2 `src/pages/Events.jsx` 改动点
在 `Events.jsx` 中进行如下两处精准嵌入：

1. **导入组件**:
   ```jsx
   import { MainFundLeaderboard } from '../components/dashboard/MainFundLeaderboard';
   ```

2. **在 Tab `dashboard` 中挂载组件**:
   ```jsx
   {/* ===== Tab: 看板数据 ===== */}
   {activeTab === 'dashboard' && (
     <div className="space-y-6">
       {/* 主力爆买 Top20 榜单 (DDE大单净量) */}
       <MainFundLeaderboard />

       {/* Full-width: Earnings Tracker */}
       <EarningsTracker />

       {/* Half-width grid: Futures + Macro */}
       <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
         <FuturesPositioning />
         <MacroIndicators />
       </div>
     </div>
   )}
   ```

---

## 5. 结论与下一步（Next Steps）
1. 方案完全符合 `PROJECT.md` 接口定义与 `ORIGINAL_REQUEST.md` 功能点 §R3。
2. 架构清晰，无直接修改原业务逻辑风险，全面支持浏览器 JSONP Fallback 与 D1 持久化查询。
3. 可由 Implementer Agent 参照规范，快速创建 `src/components/dashboard/MainFundLeaderboard.jsx` 并更新 `src/pages/Events.jsx`。
