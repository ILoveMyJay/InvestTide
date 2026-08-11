# StockScope 智能财经终端 — 升级需求与技术架构规范文档 (Requirements & Architecture Plan)

> **文档状态**：草案 / 架构设计文档  
> **面向项目**：StockScope (ILoveMyJay/stockscope)  
> **核心目标**：融合全球顶级开源交易项目（`daily_stock_analysis`、`Vibe-Trading`、`TradingAgents`）的精髓，将 StockScope 打造成集 **多数据源实时监控 + 主力大单追踪 + 多 Agent 辩论决策 + 全球资产扩展** 于一体的下一代 AI 金融终端。

---

## 目录
1. [需求一：参考 `daily_stock_analysis` 的多数据源采集与智能降级方案](#1-需求一参考-daily_stock_analysis-的多数据源采集与智能降级方案)
2. [需求二：主力资金与「大单净量 (DDX)」指标集成规范](#2-需求二主力资金与大单净量-ddx指标集成规范)
3. [需求三：开源项目 `HKUDS/Vibe-Trading` 亮点借鉴](#3-需求三开源项目-hkudsvibe-trading-亮点借鉴)
4. [需求四：开源项目 `TauricResearch/TradingAgents` 亮点借鉴](#4-需求四开源项目-tauricresearchtradingagents-亮点借鉴)
5. [StockScope 综合升级路线图与技术架构设计](#5-stockscope-综合升级路线图与技术架构设计)

---

## 1. 需求一：参考 `daily_stock_analysis` 的多数据源采集与智能降级方案

### 1.1 背景与现状
目前 StockScope 的定时采集层已支持东方财富、华尔街见闻、CNBC、MarketWatch、CME FedWatch 及美联储 FRED。参考 `ZhuLinsen/daily_stock_analysis` 的优势，需要进一步扩展全局行情、搜索引擎与社交舆情，并建立完善的接口降级（Fallback Router）机制。

### 1.2 数据源分类与扩展规划

| 类别 | 数据源组合 | 用途与优势 | 集成优先级 |
|------|-----------|------------|-----------|
| **行情数据** | **YFinance** + AkShare + Baostock + Tushare | 免登录覆盖美股、港股、日股、韩股、台股及全球 ETF | **P0** |
| **联网搜索** | **SerpAPI / Tavily / 博查 (Bocha)** / MiniMax | 为大模型分析获取最新 24h 实时新闻与个股催化事件 | **P1** |
| **社交舆情** | Stock Sentiment API (Reddit / X / Polymarket) | 捕捉散户情绪、多空热度与美股期权/预测市场偏好 | **P2** |

### 1.3 智能降级（Fallback Router）设计

```
[请求行情/新闻] ──► 尝试免费免登录源 (YFinance / 东方财富) ──(成功)──► 返回数据
                        │ (失败 / 超时 / 限流)
                        ▼
                 尝试商业 Token 源 (Tushare / 搜索引擎 API) ──(成功)──► 返回数据
                        │ (失败)
                        ▼
                 使用 D1 历史快照缓存 / 离线兜底提示 ──(成功)──► 降级展示
```

---

## 2. 需求二：主力资金与「大单净量 (DDX)」指标集成规范

### 2.1 大单净量 (DDX) 核心数据指标

主力资金与大单净量是识别机构吸筹/洗盘/出货的关键指标。集成需包含以下 5 个核心数据字段：

1. **DDE 大单净量 (DDX)**：`（超大单净买入股数 + 大单净买入股数）/ 流通总股本 * 100%`。
   - *信号规则*：DDX > 0 且连续 3 天以上飘红，说明主力机构在悄悄建仓。
2. **超大单净流入额 (Super-Large Order)**：单笔 > 100 万元或 50 万股的净交易金额（主力大户直接买卖）。
3. **大单净流入额 (Large Order)**：单笔 20 万 ~ 100 万元之间的净交易金额（游资/机构中等挂单）。
4. **主力资金净占比 (Main Inflow Ratio)**：`主力净流入额 / 总成交额`（判断主力是否具备绝对控盘力）。
5. **连续飘红天数 (Red Days)**：近 10/20 个交易日中 DDX 为正的天数占比。

### 2.2 在 StockScope 中的架构集成路径

```
数据源 (东方财富 DataCenter API / AkShare)
       │
       ▼
Cloudflare Cron Worker (交易日 15:30 自动抓取主力资金与 DDX)
       │
       ▼
D1 数据库表 `fund_flow_positioning` & `stock_dde_tracker`
       │
       ▼
Pages API `/api/dashboard?type=fund-flow` & `/api/stock-flow?symbol=600519`
       │
       ▼
前端组件:
  ├── StockDetail.jsx  ──► 「主力资金分布饼图 + DDX 10日趋势柱状图」
  └── Signals.jsx      ──► 「主力机构暴买/连续吸筹」选股信号
```

---

## 3. 需求三：开源项目 `HKUDS/Vibe-Trading` 亮点借鉴

### 3.1 项目定位
`HKUDS/Vibe-Trading` 是香港大学 (HKUDS) Data Science Lab 开源的 Agent-first 交易研究与策略评估框架。

### 3.2 信息源获取机制 (Data Layer)
- **18+ 接入源全局分层路由**：
  - **免费/开源行情**：`yfinance` (全球股票/ETF/加密), `AKShare` (A股), `Baostock`, `Tencent`, `Sina`, `Stooq`, `Mootdx` (通达信).
  - **加密货币**：`OKX`, `CCXT` (支持 Binance 永续合约及多空价格分离).
  - **商业/券商数据**：`Longbridge` (长桥 API), `Futu` (富途 API), `Tushare` (高频因子数据).
  - **本地自定义数据**：支持 CSV / Parquet / DuckDB 本地注入.
- **OHLCV 重采样与格式打通**：
  - 所有数据提供商均在统一的契约下转换成标准 OHLCV 结构，支持自动按时间跨度切片与重采样（Resampling），接口出现网络故障时自动执行无缝降级 (Fallback).

### 3.3 界面与仪表盘展示设计 (UI & Visual Presentation)
- **交互范式 — "Vibe Coding / 自然语言驱动"**：
  - 用户只需用自然语言描述分析需求，Agent 自动调用底层工具、拼装数据并输出可视化卡片。
- **核心组件与看板展示**：
  1. **相关性矩阵与热力图 (Correlation Heatmap)**：直观对比多资产（如 `AAPL`, `NVDA`, `SPY`）之间的关联强度。
  2. **实时状态卡片 (Run Cards & Status Bar)**：实时展现 Agent 推进进度、Token 预算消耗及微微调状态。
  3. **策略报告图表 (Run Detail Charts)**：高精度的收益率曲线 (Cumulative Returns)、最大回撤 (Max Drawdown)、波动率 (Volatility)、夏普比率 (Sharpe Ratio) 仪表盘。
  4. **全端集成**：支持 CLI 终端丰富组件以及现代响应式 WebUI。

---

## 4. 需求四：开源项目 `TauricResearch/TradingAgents` 亮点借鉴

### 4.1 项目定位
`TauricResearch/TradingAgents` 是 Tauric Research 与 UCLA/USC 团队开源的多 Agent 交易推理框架（arXiv: 2412.20138，配合 Trading-R1 强化学习论文）。

### 4.2 信息源获取机制 (Data Layer)
- **多元混合信息源**：
  - **实时行情 & 财报**：Finnhub API + Alpha Vantage + Tauric TradingDB（离线精选金融数据）。
  - **宏观与新闻**：Bloomberg, Yahoo Finance, EODHD, Finnhub, 美联储 FRED。
  - **社交情绪 & 预测市场**：StockTwits 情绪、Reddit 讨论帖、X (Twitter) 散户多空热度、Polymarket（预测市场下注概率）。
- **标准代码规范 (Verified Data Access Contract)**：
  - 自动根据交易所后缀规范标的代码（如 A股 `600519.SS`, `000001.SZ`, 港股 `0700.HK`, 美股 `AAPL`, 加密 `BTC-USD`），确保跨源拼接时无歧义。

### 4.3 界面与仪表盘展示设计 (UI & Visual Presentation)
- **交互范式 — "Agent 辩论过程与分工卡片流"**：
  - 支持实时进度条、Agent 思考日志 (Thought Chain) 的流式显示。
- **三大专家分析师面板 (Analyst Cards)**：
  - **基本面卡片 (Fundamentals Card)**：财务指标健康度、预警红旗 (Red Flags)。
  - **情绪卡片 (Sentiment Card)**：StockTwits/Reddit 聚合多空情绪分值与社交声量。
  - **新闻卡片 (News Card)**：全球宏观事件及对股价的传导影响分析。
- **最终决策仪表盘 (Decision Dashboard)**：
  - **五级推荐评级**：Strong Buy (强推买入) / Buy (买入) / Hold (持股观望) / Sell (卖出) / Strong Sell (强烈卖出)。
  - **做多/做空依据与风险警示**。
  - **历史决策反思图表**：展示前期历史预测与实际股价收益（Alpha vs SPY）的对比折线/柱状图。

---

## 5. StockScope 综合升级路线图与技术架构设计

综合上述四大核心需求，建议将 StockScope 分阶段升级：

```
                           StockScope 2.0 终极架构图
┌───────────────────────────────────────────────────────────────────────────────┐
│                              前端 UI 呈现层 (React + Vite)                      │
│   ┌──────────────────┐   ┌──────────────────┐   ┌──────────────────────────┐  │
│   │ 实时行情&全资产  │   │ 智能新闻&多空看板│   │ AI 多 Agent 辩论决策面板  │  │
│   └──────────────────┘   └──────────────────┘   └──────────────────────────┘  │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │ /api/dashboard & /api/stock-flow
┌──────────────────────────────────────▼────────────────────────────────────────┐
│                        Cloudflare Edge API (Functions)                        │
│   ┌────────────────────────────────────────────────────────────────────────┐  │
│   │  Fallback Router (免费源 ➔ 商业 Token 源 ➔ D1 缓存)                   │  │
│   └────────────────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────┬────────────────────────────────────────┘
                                       │ Read / Write
┌──────────────────────────────────────▼────────────────────────────────────────┐
│                        Cloudflare D1 Database (数据库)                         │
│   ├── auto_events (新闻)        ├── fund_flow (主力/DDX)                       │
│   ├── macro_indicators (宏观)   ├── agent_memories (AI 反思日志)               │
│   └── earnings_tracker (财报)   └── alpha_decay (因子衰减状态)                │
└──────────────────────────────────────▲────────────────────────────────────────┘
                                       │ Write
┌──────────────────────────────────────┴────────────────────────────────────────┐
│                    Cloudflare Cron Worker (定时采集 & AI 推理)                 │
│   ├── 30m 新闻与宏观轮询        ├── 每日收盘主力/DDX 数据入库                  │
│   ├── Multi-Agent 辩论引擎       └── 历史决策 Alpha 反思回算                      │
└───────────────────────────────────────────────────────────────────────────────┘
```

### 实施阶段划分

- **Phase 1（近期）**：集成主力资金与 DDE 大单净量（DDX）数据看板（`fund_flow` API + 前端图表）。
- **Phase 2（中期）**：引入 `yfinance` / 搜索引擎支持，完成美股、港股及跨国资产行情与新闻全覆盖。
- **Phase 3（远期）**：构建基于 LangGraph/Agent 架构的 **多角色辩论决策与历史反思机制**，提供极致的 AI 智能诊股报告。
