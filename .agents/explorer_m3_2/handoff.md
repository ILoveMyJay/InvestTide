# Handoff Report — Events.jsx Top20 主力爆买榜单调查与规格说明

## 1. Observation (客观观察)

1. **`src/pages/Events.jsx` 结构现状**:
   - 行 18-22: 定义了页面 3 个 Tab：`events` ('重大事件')、`news` ('7×24 实时快讯')、`dashboard` ('看板数据')。
   - 行 493-504: 当前 `activeTab === 'dashboard'` 区域仅包含 `<EarningsTracker />` 和双列并列的 `<FuturesPositioning />` + `<MacroIndicators />`，尚未包含主力资金爆买 Top20 榜单。
2. **后端 Edge API 结构**:
   - `functions/api/dashboard.ts` 行 259-348: 已完整支持 `type=dde_top` 查询参数。如果绑定 D1 则查询 `dde_indicators` 最新交易日按 `ddx DESC` 排序前 N 条；若缺失 D1，则自动降级至东方财富实时 API `https://push2.eastmoney.com/api/qt/clist/get?fs=m:0+t:6,m:0+t:80...` 提取前 20 爆买标的。
   - 返回 JSON 格式: `{ success: true, type: 'dde_top', count: 20, data: { topBuying: [...] } }`。
3. **前端 Service 封装**:
   - `src/services/api.js` 行 210-214: 已提供 `fetchDashboardData(type, params)` 方法，调用 `fetchDashboardData('dde_top', { limit: 20 })` 即可获取榜单数据，并内置网络重试与 JSONP 兜底能力。
4. **计算与格式化工具**:
   - `src/utils/dde.js`: 包含 `calculateControlRating`，支持 `高度控盘`、`主力建仓`、`震荡洗盘`、`主力出货`、`中性` 5 级控盘评级。
   - `src/utils/format.js`: 包含 `formatPrice` (格式化价格), `formatChange` (格式化涨跌幅), `formatAmount` (格式化万/亿金额)。

---

## 2. Logic Chain (推导逻辑链)

1. **需求链比对**:
   - 根据 `ORIGINAL_REQUEST.md` §R3 与 `PROJECT.md` Feature 8，系统要求在 `Events.jsx` 的看板数据模块中呈现全市场主力爆买 Top20 榜单。
2. **组件解耦设计**:
   - 为了符合 DRY 与 SOLID 原则，应新建单独的组件 `src/components/dashboard/MainFundLeaderboard.jsx`，与 `EarningsTracker.jsx` 等现有看板组件平级。
3. **UI 规范对齐**:
   - `Events.jsx` 采用 Tailwind CSS 与 StockScope 极客深色设计（Card, Border, Badges）。
   - 新建组件需要呈现 9 大必备字段（Rank, Ticker, Name, Price, Change%, MainNetInflow, MainRatio, DDX, Rating），并支持动态排序列（Prices, Change%, MainNetInflow, MainRatio, DDX）与行点击跳转 `/stock/:code` 的路由交互。

---

## 3. Caveats (注意事项与假设)

1. **路由跳转兼容性**:
   - 行点击使用 `useNavigate()` 跳转至 `/stock/${code}`。部分代码可能带市场前缀（如 `sh600519` 或 `600519`），`StockDetail.jsx` 内置了 `normalizeTicker`，直接传纯 6 位数字代码或完整 code 均可正常解析。
2. **数据未绑定 D1 时的在线回退机制**:
   - 若本地开发环境或 Pages 未绑定 D1，`functions/api/dashboard.ts` 会自动抓取东方财富实时大单数据，`topBuying` 数组结构保持一致，不会抛错或崩溃。

---

## 4. Conclusion (结论与实施规约)

1. **文件变更清单**:
   - **新建**: `src/components/dashboard/MainFundLeaderboard.jsx` (Top20 主力爆买榜单组件)
   - **修改**: `src/pages/Events.jsx` (导入并在 `activeTab === 'dashboard'` 区块中挂载)
2. **改动位置**:
   - `src/pages/Events.jsx`:
     - 在文件顶部导入 `import { MainFundLeaderboard } from '../components/dashboard/MainFundLeaderboard';`
     - 在 `activeTab === 'dashboard'` 视图的 `<div className="space-y-6">` 最上方添加 `<MainFundLeaderboard />`。

---

## 5. Verification Method (验证方法)

1. **本地静态与构建检查**:
   - 运行 `npm run build`，确认无 TypeScript / JSX 编译错误或未引入组件提示。
2. **UI 交互与 API 验证**:
   - 启动本地开发服务（或 Cloudflare Wrangler Pages 环境），导航至 `/events` 页面。
   - 点击切换至 **“看板数据”** 标签页。
   - 检查页面顶部是否成功渲染 **“主力爆买 Top20 榜单”** 卡片。
   - 检查表格是否正确展示 20 条标的数据，核对 9 大列（排名、代码、名称、最新价、涨跌幅、主力净买入、主力净占比、DDX净量、控盘评级）。
   - 测试表头排序功能（如按涨跌幅、主力净买入排序）与搜索框过滤功能。
   - 点击任意标的一行，验证是否流畅跳转至个股详情页 `/stock/:code`。
