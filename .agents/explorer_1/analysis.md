# StockScope 全球多源股票行情、数据引擎与新闻舆情系统 - 技术调研报告

## 摘要 (Executive Summary)

本调研报告对 StockScope 项目现有代码库（涵盖 Cloudflare Pages Functions 后端 API、Cron Worker 定时任务数据采集流、前端数据驱动服务及存储架构）进行了全面代码级审查。调研聚焦于三大核心方向：
1. **多市场行情与 Ticker Format 命名规范** (A股、港股、美股、日股、韩股、台股、ETF)
2. **行情数据引擎、API 路由、数据源及缺失 Key 平滑降级机制** (Yahoo Finance, AkShare, EastMoney)
3. **新闻与情绪引擎架构及接口现状** (SerpAPI, Tavily, Bocha, 东方财富, 华尔街见闻, CNBC, Reddit, X)

---

## 1. 多市场行情与 Ticker 代码规范调研 (Multi-Market & Ticker Format Conventions)

### 1.1 现有 SecID 与 Symbol 规范分析

在现有的代码实现中，行情系统核心依托东方财富 (EastMoney) 的 API 体系，使用 `secid` (`[market_code].[symbol]`) 作为主要数据索引格式：

| 市场/类型 | 现有代码示例 / 前缀 | EastMoney SecID 格式 | Yahoo Finance 对应 Format | 现状说明 |
| :--- | :--- | :--- | :--- | :--- |
| **A 股 (沪市 SH)** | `600519`, `688981` | `1.600519`, `1.688981` | `600519.SS`, `688981.SS` | `constants.js` 中 `getSecId` 支持 6/9/000688 开头补 `1.` |
| **A 股 (深市 SZ)** | `000001`, `300750` | `0.000001`, `0.300750` | `000001.SZ`, `300750.SZ` | `constants.js` 中 `getSecId` 支持非 6 开头补 `0.` |
| **A 股 (北交所 BJ)**| `830937`, `430047` | `0.830937` | `830937.BJ` (部分接口) | 现仅在 `AddStockModal.jsx` 针对非 6 开头归为 `0.` 区分 |
| **全球/指数** | `000001`, `N225`, `HSI`, `NDX` | `1.000001`, `100.N225`, `100.HSI`, `100.NDX` | `^N225`, `^HSI`, `^NDX` | 位于 `src/utils/constants.js` 中的 `INDEX_MAP` 字典查表 |
| **港股 (HK)** | `00700`, `09988` | `116.00700` (或 `116.` 前缀) | `0700.HK`, `9988.HK` | 在 `INDEX_MAP` 中定义 `HSI` 为 `100.HSI`；个股前缀转换尚未在 `getSecId` 全局收敛 |
| **美股 (US)** | `AAPL`, `NVDA`, `MSFT` | `105.AAPL`, `106.NVDA` | `AAPL`, `NVDA`, `MSFT` | 在 `events.ts` 与 `earnings_tracker` 中以纯符号 `NVDA` 存储；行情查询尚缺映射 |
| **日股 (JP)** | `9984`, `6758` | `105.9984` | `9984.T`, `6758.T` | 仅支持指数 `100.N225` |
| **韩股 (KR)** | `005930`, `000660` | `107.005930` | `005930.KS`, `000660.KS` | 在 `krx-flow.ts` 硬编码展示三星电子(`005930.KS`)与SK海力士持股率 |
| **台股 (TW)** | `2330` | `128.2330` | `2330.TW` | 代码库中尚无专门映射逻辑 |
| **ETF 标的** | `510300`, `159915` | `1.510300`, `0.159915` | `510300.SS`, `159915.SZ` | A股ETF遵循上交所`1.`/深交所`0.`规则 |

### 1.2 现有辅助函数分析 (`src/utils/constants.js`)

关键代码位置：`src/utils/constants.js` Lines 1-38

```javascript
// src/utils/constants.js
export const INDEX_MAP = {
  '000001': { code: '000001', secid: '1.000001', name: '上证指数', market: 'SH' },
  '399001': { code: '399001', secid: '0.399001', name: '深证成指', market: 'SZ' },
  '399006': { code: '399006', secid: '0.399006', name: '创业板指', market: 'SZ' },
  '000688': { code: '000688', secid: '1.000688', name: '科创50',   market: 'SH' },
  'N225':   { code: 'N225',   secid: '100.N225', name: '日经225',  market: 'GLOBAL' },
  'KS11':   { code: 'KS11',   secid: '100.KS11', name: '韩国KOSPI', market: 'GLOBAL' },
  'HSI':    { code: 'HSI',    secid: '100.HSI',  name: '恒生指数',  market: 'HK' },
  'NDX':    { code: 'NDX',    secid: '100.NDX',  name: '纳斯达克',  market: 'US' },
};

export function getSecId(code) {
  if (!code) return '';
  if (code.includes('.')) return code; // 已经是 secid 格式
  if (INDEX_MAP[code]) return INDEX_MAP[code].secid;
  if (code.startsWith('6') || code.startsWith('9') || code.startsWith('000688')) {
    return `1.${code}`;
  }
  return `0.${code}`;
}
```

**差距与升级改进方向**：
1. 缺乏对多市场统一前缀（如 `sh600519`, `sz000001`, `hk00700`, `usAAPL`, `jp9984`, `kr005930`, `tw2330`）的自动解析与归一化逻辑。
2. 缺乏 SecID 格式（EastMoney）与 Yahoo Ticker 格式（如 `600519.SS`, `0700.HK`, `AAPL`, `005930.KS`）之间的双向转换器 (Converter)。

---

## 2. 现有行情数据引擎、API 路由与降级机制 (Quote Engine, API Routes & Fallback)

### 2.1 API 路由与后端代理 (`functions/api/`)

目前所有行情 API 均部署在 Cloudflare Pages Functions 中：

1. **个股实时报价 (`functions/api/quote.ts`)**:
   - 目标源：`https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=f2,f3,f4,f5,f6,f9,f12,f14,f15,f16,f17,f18,f20,f21,f23,f127`
   - 缓存策略：`max-age=5`

2. **个股与大盘 K 线 (`functions/api/kline.ts`)**:
   - 目标源：`https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&klt=${klt}&fqt=1&beg=20200101&end=20500101&lmt=${lmt}&fields1=...&fields2=...`
   - 缓存策略：`max-age=30`

3. **股票搜索与联想 (`functions/api/search.ts`)**:
   - 目标源：`https://searchapi.eastmoney.com/api/suggest/get?input=${q}&type=14&token=D43BF722C8E33BDC906FB84D85E326E8`

4. **大盘整体行情与涨跌停统计 (`functions/api/market.ts`)**:
   - 目标源：`push2.eastmoney.com/api/qt/ulist.np/get?secids=1.000001,0.399001` 加上 `push2ex.eastmoney.com/getTopicZTPool` / `getTopicDTPool`

5. **核心大盘指数 (`functions/api/indices.ts`)**:
   - 批量获取 `1.000001,0.399001,0.399006,1.000688,100.N225,100.KS11,100.HSI,100.NDX`

6. **资金流向历史 (`functions/api/flow.ts`)**:
   - 目标源：`https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=30`

7. **行业板块主力流向 (`functions/api/sectors.ts`)**:
   - 目标源：`https://push2.eastmoney.com/api/qt/clist/get?fs=m:90+t:2&fid=f62&po=1&pz=20`

8. **北向/互联互通资金 (`functions/api/north.ts`)**:
   - 目标源：`https://datacenter-web.eastmoney.com/api/data/v1/get?reportName=RPT_MUTUAL_DEAL_HISTORY`

9. **韩国交易所资金 (`functions/api/krx-flow.ts`)**:
   - 包含月度外资流向及三星电子/SK海力士持股比例快照。

### 2.2 前端双重保险与直连 JSONP 降级 (`src/services/api.js`)

关键代码位置：`src/services/api.js` Lines 98-140

```javascript
// src/services/api.js
export async function fetchWithRetry(url, options = {}, retries = 1, timeoutMs = 7000) {
  // 1. 尝试 Pages Function API (/api/quote, /api/kline, etc.)
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    if (res.ok) return await res.json();
  } catch (err) {
    // 2. 降级：若在浏览器环境且请求 /api/ 路由，自动转换为直连东财 API，并通过 JSONP 跨域抓取
    if (typeof window !== 'undefined' && url.startsWith('/api/')) {
      const directUrl = getDirectEastmoneyUrl(url);
      if (directUrl) {
        try {
          const directData = await fetchJsonp(directUrl, timeoutMs);
          dataCache.set(url, directData);
          return directData; // 绕过 Cloudflare Egress IP 限制与 CORS
        } catch (jsonpErr) { ... }
      }
    }
    // 3. 内存 Cache 降级
    if (dataCache.has(url)) return dataCache.get(url);
  }
}
```

### 2.3 数据源覆盖率与缺失 API Key 处理现状

1. **EastMoney 数据源**: 已全面接入 (A股行情、K线、大盘、资金流向、板块、北向)。
2. **Yahoo Finance 数据源**: **未实现**。当前后端与前端均未接入 Yahoo Finance API (`query1.finance.yahoo.com/v8/finance/chart/...` 或 `query2.finance.yahoo.com/v10/finance/quoteSummary/...`)。
3. **AkShare 数据源**: **未实现**。项目中尚无 Python AkShare 桥接或 AkShare API 服务。
4. **现有 API Key 降级机制审查**:
   - **FRED API Key (`cron-worker/src/sources/fred.ts`)**: 若 `FRED_API_KEY` 未配置，代码会打印 warning 并返回优雅 error 对象，不会导致 Cron 挂掉。
   - **FedWatch 概率 (`cron-worker/src/sources/fedwatch.ts`)**: 若 CME 官网 HTTP 抓取失败，自动回退至内置的 2026-09-17 降息概率硬编码对象。
   - **美股财报指引 (`cron-worker/src/sources/eastmoney-earnings.ts`)**: 若东财 API 未查到标的财报，自动回退至 8 大科技巨头 (`NVDA`, `INTC`, `AMD`, `WDC`, `MSFT`, `GOOGL`, `META`, `AMZN`) 的 `fallbackMap` 静态指引数据。
   - **Cloudflare D1 数据库未绑定 (`functions/api/events.ts`, `functions/api/dashboard.ts`)**: 若 `context.env.DB` 为空（本地开发），自动返回 `SEED_EVENTS` 种子数据或 `unbound_fallback` 响应，不报 500 错误。

---

## 3. 现有新闻与舆情引擎架构 (News & Sentiment Engine)

### 3.1 Cron Worker 定时任务采集管线 (`cron-worker/src/`)

Cron Worker (运行在 Cloudflare Workers 环境，每 30 分钟由 Cron 触发，或由 `/fetch` 手动触发) 包含完整的数据抓取、评分、去重、清洗与升阶管线：

```
[源数据抓取] ──> [关键词评分与分类] ──> [Title Bigram Jaccard 去重] ──> [写入 auto_events & 自动升级至 events/calendar_events]
 (EastMoney/      (scoreAndFilter)        (deduplicateAgainstDb)              (writeAutoEvents & promoteToMajorEvents)
 Wallstreetcn/
 CNBC/MarketWatch)
```

1. **新闻源分布 (`cron-worker/src/sources/`)**:
   - `eastmoney-news.ts`: 抓取国内财经(350)、国际财经(351)、证券焦点(352)三栏目。
   - `wallstreetcn.ts`: 抓取华尔街见闻 7x24 全球实时快讯流 (`apiv1/content/lives?channel=global`).
   - `cnbc.ts`: 抓取 CNBC RSS (`Top News` 和 `Tech RSS`).
   - `marketwatch.ts`: 抓取 MarketWatch RSS (`Top Stories`).

2. **关键词分级评分与分类规则 (`cron-worker/src/filter.ts`)**:
   - 规则层级：
     - T1 核心标的 (+40 分): `NVDA`, `NVIDIA`, `AMD`, `Intel`, `WDC`, `MSFT`, `GOOGL`, `META`, `AMZN` 等。
     - T1 央行政策 (+35 分): 降息, 加息, FOMC, 美联储, Fed, 利率决议。
     - T1 财报 (+30 分): 财报, 业绩, 营收超预期, EPS, earnings, beat, miss。
     - T2 AI/半导体主题 (+25 分): AI, GPU, 算力, 大模型, HBM, 半导体, 芯片。
     - T2 云计算/CapEx (+20 分): CapEx, 资本开支, 数据中心, 云计算, Azure, AWS。
     - T2 并购/政策 (+20 分): 并购, 收购, 重组, M&A, 出口管制, 制裁, 关税。
     - T3 宏观/硬件/资金 (+15/+10 分): PCE, CPI, 光模块, CPO, DRAM, NAND, SSD, 北向资金, 韩国 KOSPI, 三星, 海力士。
     - T4 泛市场 (+5 分): 美股, 科技股, 纳斯达克, 标普, 道琼斯。
   - 过滤条件：仅保留总分 `cappedScore >= 30` 的新闻。
   - 情绪判断：匹配 `POSITIVE_PATTERNS` 与 `NEGATIVE_PATTERNS` 累加比较，输出 `positive` / `negative` / `neutral`。

3. **数据库 Jaccard 相似度去重算法 (`cron-worker/src/dedup.ts`)**:
   - 对对比标题提取 2-char Bigram 集合。
   - 计算 $J(A, B) = \frac{|A \cap B|}{|A \cup B|}$。
   - 与 `auto_events` 近 24 小时同源同日已有新闻标题对比，若 Jaccard 相似度 $> 0.6$ 则视为重复新闻剔除。

4. **重磅新闻自动升阶机制 (`cron-worker/src/promoter.ts`)**:
   - 若新闻相关度得分 $\ge 80$，或包含并购/重组/政策/美联储/FOMC/利率决议等关健词，自动转化为结构化 `EventItemRecord` 并升级写入 `events` 表（重大事件）及 `calendar_events` 表（财经日历）。

5. **边缘快讯代理 (`functions/api/flash-news.ts`)**:
   - Cloudflare Pages Function 端点，并行抓取华尔街见闻 + 东方财富快讯，根据标题前 20 字符去重，按时间降序排列，提供 30 秒 Edge Cache (`Cache-Control: public, max-age=30`)。

### 3.2 现有新闻与社交舆情数据源差距比对

对比需求目标 (R1):

| 新闻/舆情数据源 | 当前代码库状态 | 调用的文件/接口位置 | 拟补充/集成建议 |
| :--- | :--- | :--- | :--- |
| **东方财富 (EastMoney)** | ✅ 已集成 | `cron-worker/src/sources/eastmoney-news.ts`<br/>`functions/api/flash-news.ts` | 保持现有 3 大栏目及快讯 |
| **华尔街见闻 (Wallstreetcn)**| ✅ 已集成 | `cron-worker/src/sources/wallstreetcn.ts`<br/>`functions/api/flash-news.ts` | 保持 7x24 实时快讯 |
| **CNBC** | ✅ 已集成 | `cron-worker/src/sources/cnbc.ts` | 保持 RSS Top & Tech News |
| **MarketWatch** | ✅ 已集成 | `cron-worker/src/sources/marketwatch.ts` | 保持 RSS Top Stories |
| **SerpAPI (谷歌搜索)** | ❌ 未集成 | 无 | 需在 Backend/Cron 中新增 API 客户端模块，支持全局 AI 搜索与 API Key 缺失自动降级 |
| **Tavily Search** | ❌ 未集成 | 无 | 需新增 API 客户端模块，用于金融专项新闻搜索与深度提炼 |
| **Bocha (博查 AI 搜索)** | ❌ 未集成 | 无 | 需新增 API 客户端模块，支持国内 AI 网页与科技新闻检索 |
| **Reddit (美股社交舆情)** | ❌ 未集成 | 无 | 需集成 WallStreetBets / Stocks 讨论热度与散户情绪指标 |
| **X / Twitter (美股舆情)**| ❌ 未集成 | 无 | 需集成 Key Financial Influencer / Cashtag 舆情抓取或代理降级源 |

---

## 4. 数据库 schema 与存储层调研 (Storage & D1 Tables)

在 `schema.sql` 中，已存在 8 张表：
1. `users`: 用户表
2. `watchlist`: 自选股表 (`user_id`, `symbol`, `name`, `secid`, `group_name`, `added_at`, `sort_order`)
3. `user_settings`: 用户偏好表
4. `events`: 重大事件表 (`id`, `title`, `time`, `date`, `category`, `impact`, `score`, `summary`, `transmission_logic`, `related_stocks`, `source`, `source_level`, `source_url`, `link_verified`, `benefited_sectors`)
5. `calendar_events`: 财经日历表
6. `auto_events`: Cron 采集的新闻表 (`id`, `title`, `content`, `source`, `source_url`, `published_at`, `category`, `relevance_score`, `keywords`, `impact`, `is_promoted`)
7. `macro_indicators`: 宏观快照表
8. `earnings_tracker`: 财报追踪表
9. `futures_positioning`: 中信期货持仓表
10. `cron_logs`: Cron 执行日志表

**需求 R2 缺失数据库表**:
- `fund_flow_daily` 表：用于持久化每日个股/全市场超大单(>100万)、大单(20-100万)、中单、小单资金买卖流向。
- `dde_indicators` 表：用于持久化 DDE 大单净量 (DDX)、涨跌动因 (DDY) 及主力资金净占比等指标。

---

## 5. 结论与下一步技术路线建议 (Recommendations for Implementation Phase)

1. **多市场代码规范归一化**:
   - 扩展 `src/utils/constants.js`，增加 `parseTicker(input)` 与 `formatTicker(market, symbol, targetFormat)`，统一支持 `sh`, `sz`, `hk`, `us`, `jp`, `kr`, `tw` 前缀与 EastMoney SecID / Yahoo Ticker 的自由互转。

2. **多源行情引擎与降级补齐**:
   - 新建/升级多源行情引擎：优先抓取 EastMoney API，若失败或无数据自动无缝回退至 Yahoo Finance API / AkShare 免费源，保证零配置 API Key 情况下基础行情正常。

3. **全网多源 AI 新闻与美股社交舆情拓展**:
   - 在 Cron Worker 与 API 路由中扩展 API Key 驱动的 SerpAPI / Tavily / Bocha 及社交舆情 (Reddit / X) 模块，配置平滑降级机制（未配置 Key 时静默回退至 RSS 与开源快讯源，不崩溃）。

4. **DDE 大单净量与主力资金持久化 (R2)**:
   - 执行 D1 数据库 Migration，新增 `fund_flow_daily` 与 `dde_indicators` 表，并在后端计算 DDX/DDY/主力资金净占比。

5. **前端 K 线与榜单看板集成 (R3)**:
   - 在 `StockDetail.jsx` K 线正下方集成 DDX 柱状图，并在 `Events.jsx` 和 `Signals.jsx` 中增加主力爆买 Top20 榜单与 DDE 连续飘红选股信号。
