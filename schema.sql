-- 用户表 (包含管理员账户 admin)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

-- 自选股表
CREATE TABLE IF NOT EXISTS watchlist (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  secid TEXT NOT NULL,
  group_name TEXT DEFAULT '全部',
  added_at TEXT DEFAULT (datetime('now')),
  sort_order INTEGER DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id),
  UNIQUE(user_id, symbol)
);

-- 用户偏好设置表
CREATE TABLE IF NOT EXISTS user_settings (
  user_id INTEGER PRIMARY KEY,
  settings_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

-- 默认管理员账号密码
INSERT OR IGNORE INTO users (id, username, password_hash) 
VALUES (1, 'admin', 'admin123');

-- 重大事件表
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  time TEXT NOT NULL,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  impact TEXT NOT NULL,
  score INTEGER NOT NULL,
  summary TEXT NOT NULL,
  transmission_logic TEXT NOT NULL,
  related_stocks TEXT DEFAULT '[]',
  source TEXT,
  source_level TEXT,
  source_url TEXT,
  link_verified INTEGER DEFAULT 0,
  benefited_sectors TEXT DEFAULT '[]',
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- 财经日历表
CREATE TABLE IF NOT EXISTS calendar_events (
  id TEXT PRIMARY KEY,
  date TEXT NOT NULL,
  time TEXT NOT NULL,
  event TEXT NOT NULL,
  country TEXT NOT NULL,
  importance TEXT DEFAULT 'high',
  forecast TEXT,
  previous TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- 自动采集的新闻事件（Cron Worker 写入）
CREATE TABLE IF NOT EXISTS auto_events (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  content TEXT,
  source TEXT NOT NULL,
  source_url TEXT,
  published_at TEXT NOT NULL,
  category TEXT DEFAULT 'general',
  relevance_score INTEGER DEFAULT 0,
  keywords TEXT DEFAULT '[]',
  impact TEXT DEFAULT 'neutral',
  is_promoted INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- 宏观经济指标快照
CREATE TABLE IF NOT EXISTS macro_indicators (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  indicator_type TEXT NOT NULL,
  data_json TEXT NOT NULL,
  period TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);

-- 科技巨头财报追踪
CREATE TABLE IF NOT EXISTS earnings_tracker (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  symbol TEXT NOT NULL,
  company_name TEXT NOT NULL,
  report_date TEXT,
  fiscal_quarter TEXT,
  eps_estimate REAL,
  eps_actual REAL,
  revenue_estimate REAL,
  revenue_actual REAL,
  guidance TEXT,
  status TEXT DEFAULT 'upcoming',
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(symbol, report_date)
);

-- 中信期货多空持仓统计
CREATE TABLE IF NOT EXISTS futures_positioning (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trade_date TEXT NOT NULL,
  contract_code TEXT NOT NULL,
  member_name TEXT DEFAULT '中信期货',
  long_volume INTEGER,
  short_volume INTEGER,
  net_position INTEGER,
  long_change INTEGER,
  short_change INTEGER,
  updated_at TEXT DEFAULT (datetime('now')),
  UNIQUE(trade_date, contract_code, member_name)
);

-- Cron 执行日志
CREATE TABLE IF NOT EXISTS cron_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  run_at TEXT NOT NULL,
  sources_fetched TEXT NOT NULL,
  events_added INTEGER DEFAULT 0,
  events_filtered INTEGER DEFAULT 0,
  errors TEXT,
  duration_ms INTEGER,
  created_at TEXT DEFAULT (datetime('now'))
);

-- 每日个股资金流向表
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

-- DDE 大单净量与控盘指标表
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

