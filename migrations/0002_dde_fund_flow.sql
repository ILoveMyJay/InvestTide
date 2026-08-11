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
  large_amount REAL DEFAULT 0,         -- 大单净额 (元, 20-100万)
  medium_inflow REAL DEFAULT 0,        -- 中单流入金额 (元, 4-20万)
  medium_outflow REAL DEFAULT 0,       -- 中单流出金额 (元, 4-20万)
  medium_amount REAL DEFAULT 0,        -- 中单净额 (元, 4-20万)
  small_inflow REAL DEFAULT 0,         -- 小单流入金额 (元, <4万)
  small_outflow REAL DEFAULT 0,        -- 小单流出金额 (元, <4万)
  small_amount REAL DEFAULT 0,         -- 小单净额 (元, <4万)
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
