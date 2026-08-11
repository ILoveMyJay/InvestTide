# Cloudflare D1 数据库、DDE 大单净量与主力资金系统技术调研报告

## 摘要
本报告针对 StockScope 智能终端的 Cloudflare D1 数据库配置、`fund_flow_daily` 与 `dde_indicators` 数据表设计、单笔订单分类规则与 DDE 指标（DDX、DDY、主力资金占比）计算逻辑，以及 Worker / API 持久化与定时计算调度架构进行了全面的代码库调研与技术方案设计。

---

## 1. Cloudflare D1 数据库配置现状调研

### 1.1 配置文件与 Binding 绑定
代码库中共有两个 Cloudflare 配置文件，均已正确配置了名为 `stockscope-db` 的 Cloudflare D1 数据库绑定：

1. **Pages Functions 配置文件 (`wrangler.jsonc`)**:
   - 文件路径: `e:/aicode/qoder/finance/wrangler.jsonc`
   - D1 Binding 名称: `"DB"`
   - 数据库名称: `"stockscope-db"`
   - 数据库 ID: `"f6a370fc-f012-4d97-8245-415f895c80f3"`
   - 兼容日期: `"2026-07-21"`

2. **Cron Worker 配置文件 (`cron-worker/wrangler.toml`)**:
   - 文件路径: `e:/aicode/qoder/finance/cron-worker/wrangler.toml`
   - D1 Binding 名称: `"DB"`
   - 数据库名称: `"stockscope-db"`
   - 数据库 ID: `"f6a370fc-f012-4d97-8245-415f895c80f3"`
   - Cron 触发器器: `crons = ["*/30 * * * *"]` (每30分钟运行一次)

### 1.2 现存 SQL Schema 与 Migration 机制
- **当前 Schema 现状**: 根目录下的 `schema.sql` (137 行) 定义了 9 张基础表：
  1. `users` (用户表)
  2. `watchlist` (自选股表)
  3. `user_settings` (偏好设置表)
  4. `events` (重大事件表)
  5. `calendar_events` (财经日历表)
  6. `auto_events` (自动采集快讯事件表)
  7. `macro_indicators` (宏观指标表)
  8. `earnings_tracker` (财报追踪表)
  9. `futures_positioning` (期货多空持仓表)
  10. `cron_logs` (Cron 执行日志表)
- **迁移机制缺失**: 项目目前未采用 Wrangler Migration 目录 (如 `migrations/0001_xxx.sql`)，数据库表通过 `wrangler d1 execute stockscope-db --file=./schema.sql` 增量或直接初始化。
- **现状缺口**: `schema.sql` 中**尚不存在** `fund_flow_daily` 与 `dde_indicators` 两张表，需要新增 DDL 定义。

### 1.3 代码中的 D1 调用方式
- **Pages Functions 中的调用**: 见 `functions/api/events.ts`, `functions/api/dashboard.ts`, `functions/api/watchlist.ts` 等：
  ```ts
  const { DB } = context.env;
  if (!DB) return Response.json({ success: false, message: 'D1 not bound' });
  const stmt = DB.prepare('SELECT * FROM table WHERE ...');
  const res = await stmt.all();
  ```
- **Cron Worker 中的调用**: 见 `cron-worker/src/index.ts`:
  ```ts
  const stmt = db.prepare('INSERT OR REPLACE INTO table (...) VALUES (...)');
  await db.batch(batchArray);
  ```

---

## 2. 表结构设计 (`fund_flow_daily` & `dde_indicators`)

为满足历史资金流向持久化、DDX 飘红柱状图渲染及选股信号筛选需求，建议在 `schema.sql` 中新增以下 DDL 结构：

### 2.1 每日资金流向表 (`fund_flow_daily`)
记录个股每日分分层订单资金流入流出明细。

```sql
-- 每日个股资金流向表
CREATE TABLE IF NOT EXISTS fund_flow_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,                -- 股票代码 (如 600519)
  secid TEXT NOT NULL,                 -- 市场全称代码 (如 1.600519)
  trade_date TEXT NOT NULL,            -- 交易日期 (YYYY-MM-DD)
  super_large_amount REAL DEFAULT 0,   -- 超大单净额 (>100万元，单位：元)
  large_amount REAL DEFAULT 0,         -- 大单净额 (20-100万元，单位：元)
  medium_amount REAL DEFAULT 0,        -- 中单净额 (4-20万元，单位：元)
  small_amount REAL DEFAULT 0,         -- 小单净额 (<4万元，单位：元)
  main_inflow REAL DEFAULT 0,          -- 主力资金净流入 (= 超大单 + 大单，单位：元)
  main_net_ratio REAL DEFAULT 0,       -- 主力资金净占比 (%，主力净流入 / 总成交额)
  close_price REAL DEFAULT 0,          -- 当日收盘价
  change_pct REAL DEFAULT 0,           -- 当日涨跌幅 (%)
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, trade_date)
);

CREATE INDEX IF NOT EXISTS idx_fund_flow_symbol_date ON fund_flow_daily(symbol, trade_date);
```

### 2.2 DDE 大单净量与控盘指标表 (`dde_indicators`)
记录计算后的 DDE 量化指标（DDX、DDY、连红天数、主力控盘评级等）。

```sql
-- DDE 大单净量与主力指标表
CREATE TABLE IF NOT EXISTS dde_indicators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,                -- 股票代码 (如 600519)
  secid TEXT NOT NULL,                 -- 市场全称代码 (如 1.600519)
  trade_date TEXT NOT NULL,            -- 交易日期 (YYYY-MM-DD)
  ddx REAL DEFAULT 0,                  -- DDE 大单净量 (主力净买入量 / 自由流通盘 %)
  ddy REAL DEFAULT 0,                  -- 涨跌动因 ((卖笔数 - 买笔数) / 股本比率)
  ddz REAL DEFAULT 0,                  -- 大单相对强度
  main_net_ratio REAL DEFAULT 0,       -- 主力资金净占比 (%)
  super_large_net REAL DEFAULT 0,      -- 超大单净额 (元)
  large_net REAL DEFAULT 0,            -- 大单净额 (元)
  ddx_3d REAL DEFAULT 0,               -- 3日累计 DDX
  ddx_5d REAL DEFAULT 0,               -- 5日累计 DDX
  ddx_10d REAL DEFAULT 0,              -- 10日累计 DDX
  red_days_10d INTEGER DEFAULT 0,      -- 10日内 DDX 飘红天数
  continuous_red_days INTEGER DEFAULT 0, -- 连续 DDX 飘红天数
  control_rating TEXT DEFAULT '中性',   -- 主力控盘状态评级 ('高度控盘'/'主力爆买'/'中度控盘'/'主力洗盘'/'散户主导')
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, trade_date)
);

CREATE INDEX IF NOT EXISTS idx_dde_symbol_date ON dde_indicators(symbol, trade_date);
CREATE INDEX IF NOT EXISTS idx_dde_date_ddx ON dde_indicators(trade_date, ddx DESC);
```

---

## 3. 订单分类规则与 DDE 指标计算逻辑

### 3.1 逐笔订单分层分类标准 (Order Classification)
在证券市场（A股/港股/美股）中，按单笔成交金额划分订单等级：

| 订单类别 | 单笔成交金额阈值 | 资金属性 | 市场代表力量 |
|---|---|---|---|
| **超大单 (Super-Large)** | > 100 万元 (≥ 1,000,000 元) | 主力资金 | 机构、公募基金、超大私募、外资主力 |
| **大单 (Large)** | 20万 ～ 100 万元 | 主力资金 | 游资、中型机构、高净值大户 |
| **中单 (Medium)** | 4万 ～ 20 万元 | 散户/中户 | 普通中产、中等散户 |
| **小单 (Small)** | < 4 万元 (< 40,000 元) | 散户资金 | 散户、零碎单 |

- **主力资金净流入** = `超大单净额 + 大单净额`
- **散户资金净流入** = `中单净额 + 小单净额`

### 3.2 DDE (Direct Data Execution) 核心指标公式

1. **DDE 大单净量 (DDX)**:
   - **定义**: 衡量当日主力大单净买入量占股票自由流通盘比例的指标。
   - **计算公式**:
     $$\text{DDX} = \frac{\text{超大单净额} + \text{大单净额}}{\text{自由流通市值}} \times 100$$
     *(注：若使用股本，则 $\text{DDX} = \frac{\text{大单买入股数} - \text{大单卖出股数}}{\text{流通总股本}} \times 100$)*
   - **表现形式**:
     - $\text{DDX} > 0$: **飘红**（主力净买入，红柱）
     - $\text{DDX} < 0$: **飘绿**（主力净卖出，绿柱）

2. **涨跌动因 (DDY)**:
   - **定义**: 衡量筹码是由散户集中到机构主力，还是由机构主力分散到散户的动因指标。
   - **计算公式**:
     $$\text{DDY} = \frac{\text{单笔大单卖出笔数} - \text{单笔大单买入笔数}}{\text{总总股本 / 10000}} \times 100$$
   - **逻辑说明**: 主力建仓吸筹时，买单金额大而笔数少，卖单金额小而笔数多（买笔数 < 卖笔数），因此 DDY 为正；反之主力出货时，DDY 为负。

3. **主力资金净占比 (Main Fund Ratio)**:
   - **计算公式**:
     $$\text{主力资金净占比} = \frac{\text{超大单净额} + \text{大单净额}}{\text{全天总成交额}} \times 100\%$$

4. **主力控盘状态评级规则 (Control Rating Logic)**:
   - 结合 `ddx`、`continuous_red_days`、`main_net_ratio` 及 `change_pct` 综合判定：
     - **主力爆买 / 高度控盘**: `continuous_red_days` ≥ 3 且 `main_net_ratio` > 15%
     - **主力洗盘 / 逆势建仓**: `ddx` > 0 且 当日 `change_pct` < -0.5%
     - **中度控盘**: `continuous_red_days` ≥ 2 或 `ddx_5d` > 1.5%
     - **散户主导 / 主力出逃**: `ddx` < 0 且 `continuous_red_days` == 0

---

## 4. API Endpoints 与 Cron Worker 计算调度架构

### 4.1 现有后端与数据流通路
1. **现有 API (`functions/api/flow.ts`)**:
   - 接收 `secid` 参数（如 `1.600519`）。
   - 代理请求东方财富日线资金流 API: `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=30&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65`
   - 目前仅透传 upstream 原始 JSON 数据，未连接 D1 数据库。

2. **现有 Cron Worker (`cron-worker/src/index.ts`)**:
   - 部署在 Cloudflare Worker 上，每 30 分钟触发一次。
   - 已具备 `isTradingDayAfterClose()` 交易日收盘检测函数，但目前仅用于中信期货持仓拉取。

### 4.2 建议实现的 Backend 架构

#### 1. Worker 侧定时计算与持久化 (`cron-worker`)
在 `cron-worker` 中添加 DDE 与资金流获取模块：
- 在交易日收盘后 (15:30 CST) 或定期批次拉取全市场 / 自选股 / 热门股的日线资金流数据。
- 解析出 `super_large_amount`, `large_amount`, `medium_amount`, `small_amount`, `change_pct` 等。
- 计算得出 `ddx`, `ddy`, `ddx_3d`, `ddx_5d`, `continuous_red_days`, `control_rating`。
- 执行 `db.batch()` 写入 `fund_flow_daily` 与 `dde_indicators` 两张表。

#### 2. Pages Functions 侧查询接口 (`functions/api/flow.ts` & `functions/api/dashboard.ts`)
- **个股 DDE 与资金流明细 (`GET /api/flow?secid=1.600519`)**:
  - 优先从 D1 数据库 `fund_flow_daily` 与 `dde_indicators` 联表查询最近 30/150 天的历史趋势数据。
  - 若 D1 无数据或未绑定，自动降级 fallback 到东方财富 Live API 并实时计算 DDX/DDY 返回给前端。
- **主力爆买 Top20 榜单与选股信号 (`GET /api/dashboard?type=dde_top`)**:
  - 查询 D1 中最新交易日 `dde_indicators` 表：`SELECT * FROM dde_indicators WHERE trade_date = latest_date ORDER BY ddx DESC LIMIT 20`。
  - 查询连续飘红信号：`SELECT * FROM dde_indicators WHERE continuous_red_days >= 3`。

---

## 5. 结论与后续实现建议
1. 数据库准备：更新 `schema.sql` 包含 `fund_flow_daily` 与 `dde_indicators` 表，并使用 `wrangler d1 execute` 执行。
2. 数据引擎扩展：在 `cron-worker` 与 `functions/api/flow.ts` 中实现 DDE 量化计算逻辑。
3. 前端集成：在 `StockDetail.jsx` K 线图下方接入由时间轴严格对齐的 DDX 飘红柱状图，并在 `Events.jsx` 和 `Signals.jsx` 呈现主力爆买 Top20 榜单。
