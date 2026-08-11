# StockScope 前端架构、K线图表与 DDE 选股系统技术调研报告 (Technical Survey)

## 1. 调研概述 (Executive Summary)

本报告由 `explorer_3` 针对 StockScope 智能金融终端前端架构、K 线图表渲染、DDE / 主力资金看板集成以及构建配置进行的系统性技术调查。

经过对 `src/` 及项目根目录下所有配置文件（`package.json`, `vite.config.js`, `wrangler.jsonc` 等）的深入分析，梳理出前端路由布局、数据传输双重降级机制、KLineChart 指标扩展机制、Events 与 Signals 页面中的 Top20 榜单与 DDE 飘红选股信号集成路径，并完成构建脚本的静态与运行验证。

---

## 2. 前端架构、路由与 UI 组件分析 (Frontend Architecture, Routing & UI Components)

### 2.1 整体技术栈与架构设计
- **框架与构建工具**: React 18 (`react` v18.3.1), Vite 6 (`vite` v6.1.0), Tailwind CSS 3 (`tailwindcss` v3.4.17), PostCSS, Autoprefixer.
- **图表与可视化库**: 
  - `klinecharts` (v9.8.11): 用于渲染专业级 K 线走势图、均线 MA、成交量 VOL、MACD 及神奇九转 (TD9) 标注。
  - `recharts` (v2.15.1): 用于渲染 7 日主力资金柱状图、AH 跨市场资金对比图、CapEx 资本支出对比柱状图等。
- **图标与样式**: `lucide-react` (v0.475.0), `clsx` & `tailwind-merge`.
- **路由与导航**: `react-router-dom` (v6.28.2), 采用 HTML5 History 模式 `BrowserRouter`。

### 2.2 入口与路由结构 (`src/App.jsx`)
文件位置: `src/App.jsx` (Lines 36-49)
- **应用入口流程**: `src/main.jsx` 挂载 `App.jsx`。`App.jsx` 内置简单的 `localStorage` 用户鉴权状态。未登录渲染 `<Login>` 组件，已登录外包 `<Layout>` 组件。
- **路由映射关系**:
  | 路由 Path | 组件文件 | 功能描述 |
  |---|---|---|
  | `/` | `src/pages/MarketOverview.jsx` | 全场大盘指数、板块热力图、主力资金流向面板 |
  | `/events` | `src/pages/Events.jsx` | 三视图 (重大事件/7x24实时快讯/看板数据)，包含 PCE/FedWatch/CapEx/财经日历 |
  | `/watchlist` | `src/pages/Watchlist.jsx` | 用户自选股列表管理与添加模态框 |
  | `/signals` | `src/pages/Signals.jsx` | 基于自选股的 30 天实时技术策略扫描 (九转, 黄金坑, 双均线, MACD 等) |
  | `/stock/:code` | `src/pages/StockDetail.jsx` | 个股详情页 (头部行情、600px 高度 K 线图、概览/产业链/历史信号) |
  | `*` | `<Navigate to="/" replace />` | 路由未匹配时重定向至首页 |

### 2.3 核心 UI 组件分层架构
- **Layout 组件 (`src/components/layout/`)**:
  - `Layout.jsx`: 承载 Sidebar 与 TopBar，中间包含全局 `ErrorBoundary`。
  - `Sidebar.jsx`: 侧边栏导航，支持展开/折叠、暗黑主题切换 (`useTheme`)。
  - `TopBar.jsx`: 顶部栏，包含全网股票实时搜索下拉框 (基于东方财富 suggest API)、全局大盘指数滚动条、用户菜单与更新时间戳。
- **StockDetail UI (`src/pages/StockDetail.jsx`)**:
  - `StockHeader.jsx`: 呈现实时价格、涨跌幅、高低开收、PE/PB/市值 6 大指标卡片及自选状态切换。
  - `KLineChart.jsx`: 600px 高度 K 线，集成日K/周K/月K 周期切换 (`period = '101'|'102'|'103'`)。
  - **Tab 视图**:
    1. **综合概览与资金**: `FundFlowDetail.jsx` (近 7 日主力资金净流入柱状图)。
    2. **产业链拓扑**: `IndustryChain.jsx` (基于 `src/data/industryChains.js` 的上下游拓扑图)。
    3. **历史策略信号**: 渲染该股票触发的所有策略 `SignalCard.jsx`。

### 2.4 数据流与 API 容错降级机制 (`src/services/api.js`)
- `fetchWithRetry` 机制 (Lines 98-140):
  - **优先使用**: Cloudflare Pages Functions 代理路由 `/api/*`。
  - **平滑降级**: 当 Pages Functions 遇到 HTTP 错误或网络超时时，系统自动识别 URL 类型并通过 `getDirectEastmoneyUrl` 转换为东方财富官方 HTTP / JSONP 实时接口（如 `push2.eastmoney.com` 或 `push2his.eastmoney.com`），绕过跨域限制与后端故障。

---

## 3. K线图表实现细节、时间轴同步与 DDX 集成方案 (K-Line Implementation & DDX Integration)

### 3.1 现有的 KLineChart 实现细节 (`src/components/charts/KLineChart.jsx`)
- **初始化逻辑**:
  - 通过 `klinecharts.init(chartRef.current, { styles: ... })` 挂载实例。
  - 核心配置: `type: 'candle_solid'`, 上涨 `#e53e3e` (红涨), 下跌 `#38a169` (绿跌)。
  - 留白设置: `margin: { top: 0.22, bottom: 0.1 }`，预留 22% 顶部留白防止神奇九转 (TD9) 角标被顶部指标数据覆盖或切边。
- **内置副图 indicators**:
  - `chart.createIndicator('MA', true, { id: 'candle_pane' })`: 主图叠加移动平均线。
  - `chart.createIndicator('VOL', false, { height: 110 })`: 副图 1 成交量。
  - `chart.createIndicator('MACD', false, { height: 130 })`: 副图 2 MACD 指标。
- **神奇九转 (TD9) Overlay 绘制**:
  - 依靠 `getCompletedTD9Sequence(data)` 计算买入/卖出 1..9 序列。
  - 调用 `chart.createOverlay({ name: 'simpleAnnotation', points: [{ timestamp, value }] })` 绘制标注。

### 3.2 KLineCharts 时间轴 (X-Axis) 跨副图同步原理
- `klinecharts` 内部通过单一的数据游标 (Data Window Index) 控制所有 Pane (`candle_pane`, `VOL_pane`, `MACD_pane` 等)。
- 当调用 `chart.applyNewData(formattedData)` 时，所有 Pane 共享同一份 `formattedData` 时间戳数组 (`timestamp`)。用户做缩放 (Zoom)、拖拽 (Pan) 或移动十字光标 (Crosshair) 时，X 轴时间线在主图与所有副图之间保持 100% 自动精确对齐。

### 3.3 DDX 飘红/飘绿柱状图、买卖分流比与主力控盘评级的集成设计

#### 3.3.1 DDX 计算公式与数据要求
- **DDX (DDE 大单净量)** 定义: 超大单与大单净买入量占流通盘 (或成交量) 的万分比或百分比。
  $$\text{DDX}_t = \frac{\text{SuperLargeNetVol}_t + \text{LargeNetVol}_t}{\text{CapitalShares}} \times 100$$
- **数据来源**: 东方财富资金流向 API (`/api/flow?secid=...`) 返回的 `klines` 逗号分隔字符串，包含每日 `超大单净额` (`superLarge`)、`大单净额` (`large`)、`中单净额` (`medium`)、`小单净额` (`small`)。

#### 3.3.2 方案 A: 扩展 klinecharts 自定义副图指标 (Custom Indicator Registration)
在 `KLineChart.jsx` 中注册 `DDX` 自定义指标：
```js
import { registerIndicator } from 'klinecharts';

registerIndicator({
  name: 'DDX',
  shortName: 'DDX 大单净量',
  calc: (kLineDataList) => {
    return kLineDataList.map(item => ({
      ddx: item.ddx || 0,
    }));
  },
  render: (ctx, { bar, ... }) => {
    // 绘制 DDX 飘红 (#e53e3e) / 飘绿 (#38a169) 柱状图
  }
});

// 在 init 后添加 DDX 副图
chart.createIndicator('DDX', false, { height: 120 });
```

#### 3.3.3 方案 B: 在 `StockDetail.jsx` K 线下方打造「主力资金与 DDE 看板组件」
在 `<KLineChart>` 正下方创建专门的 `<DDEFundFlowDashboard flowData={flowData} klineData={klineData} />`：
1. **DDX 飘红/飘绿柱状走势图**: 呈现近 30 个交易日 DDX 值的双色柱状图，支持与 K 线同步的时间区间联动。
2. **买卖分流比 (Flow Ratio)**: 饼图/比例条展示超大单+大单 (主力) vs 中单+小单 (散户) 的流入占比。
3. **主力控盘状态评级 (Control Status Rating)**:
   - **高度控盘 (High Control)**: DDX 连续飘红 ≥ 3 天且主力净占比 > 15%。
   - **主力建仓 (Accumulation)**: DDX 刚转红且主力净增量显著。
   - **震荡洗盘 (Washout)**: DDX 红绿相间、净量波动较小。
   - **主力出货 (Distribution)**: DDX 连续飘绿 ≥ 3 天。

---

## 4. Top20 主力爆买榜单与 DDE 连续飘红信号展示 (Events.jsx & Signals.jsx)

### 4.1 `Events.jsx` 显示 Top20 主力爆买榜单 (Top20 Main Fund Buying Leaderboard)
- **目标**: 在 `Events.jsx` 的 **看板数据** (`dashboard`) Tab 中增设「全市场主力爆买 Top20 榜单」。
- **数据提取**: 调用 `/api/sectors` 或全市场行情排序接口 (`/api/market`) 按主力净流入额 (`f62`) 或超大单净额排序，取前 20 名标的。
- **UI 展示结构**:
  - 表格/卡片包含: 排名 (1~20)、股票代码与名称、最新价与涨跌幅、超大单净额、大单净额、主力净占比 (%)、DDX 状态 (连续飘红天数)。

### 4.2 `Signals.jsx` 显示 DDE 连续飘红选股信号 (DDE Continuous Red Signals)
- **策略实现**: 在 `src/strategies/` 下新建 `ddeRed.js` 策略模块：
  ```javascript
  export function checkDdeRedSignal(klines, flowData) {
    // 检验最近 3~5 个交易日 DDX / 主力资金净额是否连续为正 (飘红)
    // 返回 { type: 'BUY', code: 'DDE_RED', name: 'DDE 连续飘红', confidence: 85-95, ... }
  }
  ```
- **策略元数据注册**: 在 `src/strategies/index.js` 的 `STRATEGIES_META` 数组中添加：
  ```javascript
  {
    id: 'DDE_RED',
    name: 'DDE 连续飘红选股',
    description: '主力资金与 DDE 大单净量连续 3~5 日持续飘红买入信号'
  }
  ```
- **页面集成**: 用户在 `Signals.jsx` 页面顶部策略 Filter 中选择「DDE 连续飘红选股」时，系统自动对自选股池扫描出符合连红条件的标的，并展示其飘红天数、主力累计净买入额与图形化信号卡片。

---

## 5. 构建配置与 TypeScript/JS 类型排错 (Build Setup)

### 5.1 构建脚本与依赖配置 (`package.json`)
- `scripts`:
  - `dev`: `vite`
  - `build`: `vite build`
  - `preview`: `vite preview`
- 生产依赖 (`dependencies`): `react`, `react-dom`, `react-router-dom`, `recharts`, `klinecharts`, `lucide-react`, `clsx`, `tailwind-merge`, `jose`.
- 开发依赖 (`devDependencies`): `@vitejs/plugin-react`, `vite`, `tailwindcss`, `postcss`, `autoprefixer`, `@types/react`, `@types/react-dom`.

### 5.2 构建测试与排错结论
- **Vite 配置 (`vite.config.js`)**: 别名 `@` 正确映射至 `./src`，开发代理与静态打包生成标准 `./dist` 目录。
- **Wrangler 配置 (`wrangler.jsonc`)**: 设置 `pages_build_output_dir = "./dist"`，配合 Cloudflare Pages 全自动部署。
- **验证结果**: 执行 `npm run build` 打包成功（输出在 `./dist` 目录），没有任何阻塞性 React / JS 缺失导出错误或语法问题。

---

## 6. 结论与下一步交接建议 (Conclusions & Recommendations)

1. **架构清晰**: 现有的 React + Vite + Tailwind 结构高度规范，`api.js` 的双重平滑降级机制非常健壮。
2. **DDX 集成具备完备条件**: `StockDetail.jsx` 结构模块化良好，可通过在 `KLineChart.jsx` 正下方加入 DDX 走势图与控盘评级看板，完美满足 R3 需求。
3. **榜单与选股拓展路径明确**: `Events.jsx` 已有 Tab 架构，可轻松承载 Top20 榜单；`Signals.jsx` 已具备模块化策略扫描引擎，只需添加 `ddeRed.js` 策略模块即可实现 DDE 连红选股。
