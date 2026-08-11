# Original User Request

## Initial Request — 2026-08-11T09:52:57+08:00

<USER_REQUEST>
构建并集成全网多源股票行情/新闻引擎，并在 StockScope 智能终端个股 K 线下方增加「主力资金与 DDE 大单净量 (DDX)」实时图表看板与选股信号。

Working directory: e:/aicode/qoder/finance
Integrity mode: development

## Requirements

### R1. 全球多市场与多源数据接入引擎 (Multi-Market & Multi-Source Data Engine)
支持 A 股、港股、美股、日股、韩股、台股及 ETF 标的行情接入，集成全球 AI 新闻搜索（SerpAPI/Tavily/Bocha/东财/华尔街见闻/CNBC）与美股社交舆情（Reddit/X）。内置平滑降级（Fallback）机制，当增值 API Key 未配置时自动切回免费零配置数据源。

### R2. DDE 大单净量与主力资金分析系统 (DDE & Main Fund Flow System)
解析超大单 (>100万)、大单 (20-100万)、中单、小单资金买卖流向，计算 DDE 大单净量 (DDX)、涨跌动因 (DDY) 及主力资金净占比。在 Cloudflare D1 中持久化 fund_flow_daily 与 dde_indicators 表。

### R3. 前端 K 线下方图表集成与全市场榜单 (Frontend UI & Dashboard Integration)
在个股详情页 (StockDetail.jsx) K 线走势图正下方，增加与 K 线时间轴严格对齐的 DDX 飘红/飘绿柱状走势图、资金买卖分流比与主力控盘状态评级。在看板数据 (Events.jsx) 与信号页 (Signals.jsx) 中呈现主力爆买 Top20 榜单与 DDE 连续飘红选股信号。

## Acceptance Criteria

### 行情与新闻多源接入
- [ ] 支持通过统一前缀查询 A股、港股、美股、日股、韩股、台股及 ETF 的行情与指标。
- [ ] 当增值 API Key 未配置时，系统能无缝回退至 Yahoo Finance / AkShare / 东方财富免费数据源，且不报崩溃错误。

### 主力资金与 DDE 数据精度
- [ ] 准确计算并呈现个股与全市场超大单净额、大单净额、主力净占比及 DDX 净量值。
- [ ] Cloudflare D1 fund_flow_daily 和 dde_indicators 数据库表成功创建并持久化历史数据。

### 前端 UI 与可视化图表
- [ ] 在 StockDetail.jsx K 线图正下方流畅渲染 DDX 飘红/飘绿双色柱状走势图及分流比。
- [ ] npm run build 构建成功，且无 TypeScript / JS 类型导出错误。
</USER_REQUEST>
