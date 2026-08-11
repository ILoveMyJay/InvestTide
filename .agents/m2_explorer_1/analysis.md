# Milestone 2 — DDE 大单净量与主力资金后端及 D1 持久化设计规范报告

## 摘要 (Executive Summary)

本报告针对 StockScope 智能终端 Milestone 2 (DDE & Main Fund Flow Backend + D1 Database Persistence) 进行系统性的数据库 Schema 规范制定、订单分类标准建立、DDE 量化指标算法推导及 API / Cron Worker 架构设计。

报告产出涵盖：
1. **Cloudflare D1 数据库 DDL**: 完整定义 `fund_flow_daily`（每日资金流向表）与 `dde_indicators`（DDE 控盘指标表）建表 SQL 及迁移脚本 `migrations/0002_dde_fund_flow.sql`。
2. **订单分类与 DDE 指标算术法则**: 严格划分超大单 (>100w)、大单 (20-100w)、中单 (4-20w)、小单 (<4w)，推导 DDX、DDY、主力净占比公式，并建立确定性的主力控盘 5 级状态评级体系（高度控盘、主力建仓、震荡洗盘、主力出货、中性）。
3. **后端 API & Worker 接口规范**: 详细设计 `functions/api/dde.ts`、`functions/api/dashboard.ts` (支持 `type=dde_top` 和 `type=dde_signals`) 以及 `cron-worker/` 批处理抓取与 D1 `db.batch()` 写入规范，并附带优雅平滑降级（EastMoney Live API Fallback）机制。

---

## 1. D1 数据库 Schema 设计与迁移脚本

为支持高吞吐历史查询、K 线对齐 DDX 渲染及全市场主力爆买 Top20 榜单筛选，在 Cloudflare D1 数据库中增加以下两张核心表。

### 1.1 每日资金流向表 (`fund_flow_daily`)

记录个股每日分层订单资金买卖流入流出明细。

```sql
-- 1. 每日个股资金流向表
CREATE TABLE IF NOT EXISTS fund_flow_daily (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,                -- 股票代码 (如 '600519', '000001', '00700')
  secid TEXT NOT NULL,                 -- 市场标示代码 (如 '1.600519', '0.000001')
  trade_date TEXT NOT NULL,            -- 交易日期 (YYYY-MM-DD)
  super_large_inflow REAL DEFAULT 0,   -- 超大单流入金额 (元, >100万)
  super_large_outflow REAL DEFAULT 0,  -- 超大单流出金额 (元, >100万)
  super_large_amount REAL DEFAULT 0,   -- 超大单净额 (元, 流入 - 流出)
  large_inflow REAL DEFAULT 0,         -- 大单流入金额 (元, 20-100万)
  large_outflow REAL DEFAULT 0,        -- 大单流出金额 (元, 20-100万)
  large_amount REAL DEFAULT 0,         -- 大单净额 (元, 流入 - 流出)
  medium_inflow REAL DEFAULT 0,        -- 中单流入金额 (元, 4-20万)
  medium_outflow REAL DEFAULT 0,       -- 中单流出金额 (元, 4-20万)
  medium_amount REAL DEFAULT 0,        -- 中单净额 (元, 流入 - 流出)
  small_inflow REAL DEFAULT 0,         -- 小单流入金额 (元, <4万)
  small_outflow REAL DEFAULT 0,        -- 小单流出金额 (元, <4万)
  small_amount REAL DEFAULT 0,         -- 小单净额 (元, 流入 - 流出)
  main_inflow REAL DEFAULT 0,          -- 主力资金净流入 (元, 超大单净额 + 大单净额)
  retail_inflow REAL DEFAULT 0,        -- 散户资金净流入 (元, 中单净额 + 小单净额)
  total_turnover REAL DEFAULT 0,       -- 当日全天总成交额 (元)
  main_net_ratio REAL DEFAULT 0,       -- 主力资金净占比 (%, 主力净流入 / 总成交额 * 100)
  close_price REAL DEFAULT 0,          -- 当日收盘价
  change_pct REAL DEFAULT 0,           -- 当日涨跌幅 (%)
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, trade_date)
);

CREATE INDEX IF NOT EXISTS idx_fund_flow_symbol_date ON fund_flow_daily(symbol, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_fund_flow_date_main ON fund_flow_daily(trade_date, main_inflow DESC);
```

### 1.2 DDE 大单净量与控盘指标表 (`dde_indicators`)

存储经量化模型计算后的 DDE 核心指标、多日累计量及主力控盘状态评级。

```sql
-- 2. DDE 大单净量与控盘指标表
CREATE TABLE IF NOT EXISTS dde_indicators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,                -- 股票代码 (如 '600519')
  secid TEXT NOT NULL,                 -- 市场标示代码 (如 '1.600519')
  trade_date TEXT NOT NULL,            -- 交易日期 (YYYY-MM-DD)
  ddx REAL DEFAULT 0,                  -- DDE 大单净量 (% = 主力净买入量 / 自由流通盘)
  ddy REAL DEFAULT 0,                  -- 涨跌动因 (% = (卖笔数 - 买笔数) / 股本比率)
  ddz REAL DEFAULT 0,                  -- 大单相对强度
  main_net_ratio REAL DEFAULT 0,       -- 主力资金净占比 (%)
  super_large_net REAL DEFAULT 0,      -- 超大单净额 (元)
  large_net REAL DEFAULT 0,            -- 大单净额 (元)
  medium_net REAL DEFAULT 0,           -- 中单净额 (元)
  small_net REAL DEFAULT 0,            -- 小单净额 (元)
  ddx_3d REAL DEFAULT 0,               -- 3日累计 DDX (%)
  ddx_5d REAL DEFAULT 0,               -- 5日累计 DDX (%)
  ddx_10d REAL DEFAULT 0,              -- 10日累计 DDX (%)
  red_days_10d INTEGER DEFAULT 0,      -- 10日内 DDX 飘红天数
  continuous_red_days INTEGER DEFAULT 0, -- 连续 DDX 飘红天数
  control_rating TEXT DEFAULT '中性',   -- 主力控盘评级: '高度控盘'/'主力建仓'/'震荡洗盘'/'主力出货'/'中性'
  close_price REAL DEFAULT 0,          -- 收盘价
  change_pct REAL DEFAULT 0,           -- 涨跌幅 (%)
  float_shares REAL DEFAULT 0,         -- 自由流通股本 (股)
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, trade_date)
);

CREATE INDEX IF NOT EXISTS idx_dde_symbol_date ON dde_indicators(symbol, trade_date DESC);
CREATE INDEX IF NOT EXISTS idx_dde_date_ddx ON dde_indicators(trade_date, ddx DESC);
CREATE INDEX IF NOT EXISTS idx_dde_continuous_red ON dde_indicators(trade_date, continuous_red_days DESC);
```

### 1.3 数据库迁移文件说明

为保证数据库版本追溯与环境可重复部署：
- 追加 DDL 语句至根目录 `schema.sql` 末尾。
- 创建独立迁移文件 `migrations/0002_dde_fund_flow.sql`，包含上述建表与索引语句。执行命令：
  `wrangler d1 execute stockscope-db --file=./migrations/0002_dde_fund_flow.sql`

---

## 2. 订单分类规则与 DDE 量化计算逻辑设计

### 2.1 逐笔订单分层分类标准

根据单笔成交金额（Order Value $V$）严格划分资金属性：

| 订单类别 | 单笔成交金额条件 | 资金归属 | 代表市场力量 |
|---|---|---|---|
| **超大单 (Super-Large)** | $V \ge 1,000,000$ 元（即 $> 100$ 万元） | 主力资金 | 机构、公募基金、超大私募、外资主力 |
| **大单 (Large)** | $200,000 \le V < 1,000,000$ 元（即 $20$ 万～ $100$ 万元） | 主力资金 | 游资、中型机构、高净值大户 |
| **中单 (Medium)** | $40,000 \le V < 200,000$ 元（即 $4$ 万～ $20$ 万元） | 散户/中户 | 中产散户、中户投资者 |
| **小单 (Small)** | $V < 40,000$ 元（即 $< 4$ 万元） | 散户资金 | 散户、散户零碎单 |

**核心计算衍生项**：
- $\text{主力资金净流入 } F_{\text{main}} = \text{超大单净额} + \text{大单净额}$
- $\text{散户资金净流入 } F_{\text{retail}} = \text{中单净额} + \text{小单净额}$
- $\text{主力资金净占比 } R_{\text{main}} = \frac{F_{\text{main}}}{\text{全天总成交额 } V_{\text{total}}} \times 100\%$

### 2.2 DDE (Direct Data Execution) 核心指标公式

#### 1. DDE 大单净量 (DDX)
衡量当日主力大单净买入量占股票自由流通盘比例：
$$\text{DDX} = \frac{\text{超大单净额} + \text{大单净额}}{\text{自由流通市值}} \times 100$$
*(注：在按股本计算时，$\text{DDX} = \frac{\text{主力大单净买入股数}}{\text{自由流通股本}} \times 100$)*
- $\text{DDX} > 0$ 时表现为**飘红**（红柱，主力净买入）；
- $\text{DDX} \le 0$ 时表现为**飘绿**（绿柱，主力净卖出）。

#### 2. 涨跌动因 (DDY)
衡量筹码集中度变化的动因指标：
$$\text{DDY} = \frac{\text{单笔大单卖出笔数} - \text{单笔大单买入笔数}}{\text{自由流通总股本} / 10000} \times 100$$
*(逻辑：主力吸筹建仓时，买单金额大而笔数少，卖单金额小而笔数多，买笔数 < 卖笔数，故 DDY > 0)*

#### 3. 大单相对强度 (DDZ)
$$\text{DDZ} = \frac{\text{超大单净额} + 0.5 \times \text{大单净额}}{\text{全天总成交额}} \times 100 \times \text{权重系数}$$

#### 4. 多日累计与连红天数
- $\text{DDX}_{3d} = \sum_{t=0}^{2} \text{DDX}_t$
- $\text{DDX}_{5d} = \sum_{t=0}^{4} \text{DDX}_t$
- $\text{DDX}_{10d} = \sum_{t=0}^{9} \text{DDX}_t$
- `red_days_10d`: 近 10 个交易日中满足 $\text{DDX}_t > 0$ 的天数。
- `continuous_red_days`: 从最新交易日 $t=0$ 向前递推连续满足 $\text{DDX}_t > 0$ 的天数。若最新日 $\text{DDX}_0 \le 0$，则连红天数为 0。

### 2.3 主力控盘状态评级算法 (Control Rating Rules)

系统结合 `ddx`、`continuous_red_days`、`main_net_ratio` 以及 `change_pct` 建立以下严格、互斥的优先级评级判定流程：

```ts
export function calculateControlRating(metrics: {
  ddx: number;
  mainNetRatio: number;
  changePct: number;
  continuousRedDays: number;
  ddx5d: number;
}): '高度控盘' | '主力建仓' | '震荡洗盘' | '主力出货' | '中性' {
  const { ddx, mainNetRatio, changePct, continuousRedDays, ddx5d } = metrics;

  // 1. 震荡洗盘 (优先捕获资金逆势买入但股价下挫的洗盘形态)
  if (ddx > 0 && changePct < -0.5) {
    return '震荡洗盘';
  }

  // 2. 高度控盘 (连红≥3天且主力净占比>10% 或 5日累计DDX>3.0%)
  if (continuousRedDays >= 3 && mainNetRatio > 10.0 || ddx5d > 3.0) {
    return '高度控盘';
  }

  // 3. 主力建仓 (单日大单大幅净流入且股价平稳/上升)
  if (ddx > 0.5 && mainNetRatio > 5.0 && changePct >= -0.5) {
    return '主力建仓';
  }

  // 4. 主力出货 (大单显著净流出)
  if (ddx < -0.5 && mainNetRatio < -5.0) {
    return '主力出货';
  }

  // 5. 默认中性
  return '中性';
}
```

---

## 3. 代码规范与架构设计 (API Routes & Cron Worker)

### 3.1 `functions/api/dde.ts` 设计规范

#### 请求接口
`GET /api/dde?code=600519&days=60`
- `code` 或 `secid`: 股票代码（支持 `600519` 或 `1.600519`）。
- `days`: 查询天数（默认 60，上限 150）。

#### 数据库查询与 Fallback 降级逻辑
1. **D1 查询流程**:
   - 检查 `context.env.DB` 存在。
   - 联表查询 `dde_indicators` 与 `fund_flow_daily`：
     ```sql
     SELECT 
       d.trade_date, d.ddx, d.ddy, d.ddz, d.main_net_ratio,
       d.super_large_net, d.large_net, d.medium_net, d.small_net,
       d.ddx_3d, d.ddx_5d, d.ddx_10d, d.red_days_10d, d.continuous_red_days,
       d.control_rating, d.close_price, d.change_pct,
       f.super_large_inflow, f.super_large_outflow,
       f.large_inflow, f.large_outflow
     FROM dde_indicators d
     LEFT JOIN fund_flow_daily f ON d.symbol = f.symbol AND d.trade_date = f.trade_date
     WHERE d.symbol = ?
     ORDER BY d.trade_date ASC
     LIMIT ?;
     ```
2. **未绑定 D1 或数据缺失时 Fallback 降级**:
   - 请求东方财富日线资金流 API: `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get?secid=${secid}&klt=101&lmt=${days}&fields1=f1,f2,f3,f7&fields2=f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61,f62,f63,f64,f65`
   - 在内存中实时计算 `ddx`, `ddy`, `continuous_red_days` 与 `control_rating` 后返回。

#### 统一返回 JSON 格式
```json
{
  "success": true,
  "source": "d1", // 或 "eastmoney_fallback"
  "code": "600519",
  "secid": "1.600519",
  "summary": {
    "latestDate": "2026-08-10",
    "ddx": 1.25,
    "ddy": 0.85,
    "mainNetRatio": 12.4,
    "superLargeNet": 45000000,
    "largeNet": 23000000,
    "continuousRedDays": 4,
    "controlRating": "高度控盘"
  },
  "history": [
    {
      "date": "2026-08-10",
      "close": 1720.5,
      "changePct": 1.85,
      "ddx": 1.25,
      "ddy": 0.85,
      "superLargeNet": 45000000,
      "largeNet": 23000000,
      "mediumNet": -12000000,
      "smallNet": -56000000,
      "mainInflow": 68000000,
      "mainRatio": 12.4,
      "continuousRedDays": 4,
      "rating": "高度控盘"
    }
  ]
}
```

---

### 3.2 `functions/api/dashboard.ts` 扩展规范 (type=dde_top & dde_signals)

在现有 `dashboard.ts` 的 `switch (type)` 分支中增加 `dde_top` 和 `dde_signals`：

#### `case 'dde_top'` (主力爆买 Top20 榜单)
- **参数**: `limit` (默认 20)。
- **SQL 查询**:
  ```sql
  -- 获取 D1 中最新交易日
  SELECT MAX(trade_date) AS latest_date FROM dde_indicators;

  -- 按 ddx 降序获取 Top20 主力爆发股
  SELECT d.*, w.name 
  FROM dde_indicators d
  LEFT JOIN watchlist w ON d.symbol = w.symbol
  WHERE d.trade_date = ?
  ORDER BY d.ddx DESC
  LIMIT ?;
  ```
- **Fallback**: 若 D1 无记录，调用东方财富实时资金流排行接口 (`https://push2.eastmoney.com/api/qt/clist/get?...&fid=f184`) 实时映射返回。

#### `case 'dde_signals'` (DDE 连续飘红选股信号)
- **SQL 查询**:
  ```sql
  SELECT * FROM dde_indicators 
  WHERE trade_date = (SELECT MAX(trade_date) FROM dde_indicators)
    AND continuous_red_days >= 3
  ORDER BY continuous_red_days DESC, ddx DESC
  LIMIT 30;
  ```

---

### 3.3 `cron-worker/` 批处理与 D1 写操作规范

#### 1. 抓取模块扩展 (`cron-worker/src/sources/eastmoney-dde.ts`)
新建模块获取热门及自选个股每日资金流向与 DDE 数据：
- 定时检测: 交易日收盘后 (15:30 CST)。
- 请求 EastMoney 接口获取日线资金流。
- 解析出 `super_large_amount`, `large_amount`, `medium_amount`, `small_amount`, `change_pct` 等字段。
- 依次计算 `ddx`, `ddy`, `ddx_3d`, `ddx_5d`, `continuous_red_days`, `control_rating`。

#### 2. D1 `db.batch()` 批处理写入代码规范
在 `cron-worker/src/index.ts` 中实现批量存储：

```ts
export async function writeDdeAndFundFlow(
  db: D1Database,
  ddeRecords: DdeRecord[],
  flowRecords: FundFlowRecord[]
): Promise<void> {
  if (!db || ddeRecords.length === 0) return;

  const stmtFlow = db.prepare(`
    INSERT OR REPLACE INTO fund_flow_daily
    (symbol, secid, trade_date, super_large_inflow, super_large_outflow, super_large_amount,
     large_inflow, large_outflow, large_amount, medium_inflow, medium_outflow, medium_amount,
     small_inflow, small_outflow, small_amount, main_inflow, retail_inflow, total_turnover,
     main_net_ratio, close_price, change_pct, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  const stmtDde = db.prepare(`
    INSERT OR REPLACE INTO dde_indicators
    (symbol, secid, trade_date, ddx, ddy, ddz, main_net_ratio, super_large_net, large_net,
     medium_net, small_net, ddx_3d, ddx_5d, ddx_10d, red_days_10d, continuous_red_days,
     control_rating, close_price, change_pct, float_shares, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
  `);

  const batch: D1PreparedStatement[] = [];

  for (const f of flowRecords) {
    batch.push(stmtFlow.bind(
      f.symbol, f.secid, f.trade_date, f.super_large_inflow, f.super_large_outflow, f.super_large_amount,
      f.large_inflow, f.large_outflow, f.large_amount, f.medium_inflow, f.medium_outflow, f.medium_amount,
      f.small_inflow, f.small_outflow, f.small_amount, f.main_inflow, f.retail_inflow, f.total_turnover,
      f.main_net_ratio, f.close_price, f.change_pct
    ));
  }

  for (const d of ddeRecords) {
    batch.push(stmtDde.bind(
      d.symbol, d.secid, d.trade_date, d.ddx, d.ddy, d.ddz, d.main_net_ratio, d.super_large_net, d.large_net,
      d.medium_net, d.small_net, d.ddx_3d, d.ddx_5d, d.ddx_10d, d.red_days_10d, d.continuous_red_days,
      d.control_rating, d.close_price, d.change_pct, d.float_shares
    ));
  }

  // D1 batch 执行限制: 推荐每批次不超过 500 条语句
  const chunkSize = 400;
  for (let i = 0; i < batch.length; i += chunkSize) {
    await db.batch(batch.slice(i, i + chunkSize));
  }
}
```

---

## 4. 结论与后续实施路线图

1. **Task 1 达成**: 完成 `fund_flow_daily` 与 `dde_indicators` 建表 DDL 语法制定及 `migrations/0002_dde_fund_flow.sql` 迁移文件规范。
2. **Task 2 达成**: 建立清晰的单笔订单分类法则（>100w, 20-100w, 4-20w, <4w），推导完整的 DDE 核心公式与确定性的主力控盘评级算法。
3. **Task 3 达成**: 规范 `functions/api/dde.ts`、`functions/api/dashboard.ts` (type=dde_top, dde_signals) 接口与 `cron-worker` 定时抓取/D1 batch 持久化流。

接下来可交付 Implementer 实施组在 Milestone 2 中完整编写代码及部署迁移。
