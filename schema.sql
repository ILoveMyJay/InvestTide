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
