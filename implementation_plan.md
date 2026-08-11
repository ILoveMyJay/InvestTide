# Implementation Plan - D1 Schema Update & Dashboard API

## 任务目标
1. 更新 `schema.sql`，向数据库 Schema 文件末尾追加 5 张新数据表：
   - `auto_events`
   - `macro_indicators`
   - `earnings_tracker`
   - `futures_positioning`
   - `cron_logs`
2. 执行 D1 远程数据库迁移命令，将这 5 张表在 Cloudflare D1 远程数据库中创建。
3. 创建 Cloudflare Pages Function 接口 `functions/api/dashboard.ts`，提供针对这 5 类数据的 RESTful 查询能力。

## 详细步骤

### 步骤 1：更新 `schema.sql`
在 `e:\aicode\qoder\finance\schema.sql` 文件末尾使用追加/替换方式，保留原有的全部建表及数据插入语句，追加 5 张表结构定义。

### 步骤 2：执行 5 条 Wrangler D1 Execute 远程建表命令
依次执行：
1. `auto_events` 语句
2. `macro_indicators` 语句
3. `earnings_tracker` 语句
4. `futures_positioning` 语句
5. `cron_logs` 语句

### 步骤 3：编写 `functions/api/dashboard.ts`
- 实现 `onRequestGet: PagesFunction<Env>`
- 解析 query 参数 `type` 及可选的 `min_score`
- 根据 `type` 执行相对应的 D1 SQL 语句：
  - `earnings`: `SELECT * FROM earnings_tracker WHERE status IN ('upcoming', 'reported') ORDER BY report_date ASC`
  - `futures`: `SELECT * FROM futures_positioning ORDER BY trade_date DESC LIMIT 35`
  - `macro`: `SELECT * FROM macro_indicators WHERE id IN (SELECT MAX(id) FROM macro_indicators GROUP BY indicator_type) ORDER BY id DESC`
  - `auto-news`: `SELECT * FROM auto_events WHERE relevance_score >= ? ORDER BY relevance_score DESC, published_at DESC LIMIT 50`
  - `cron-logs`: `SELECT * FROM cron_logs ORDER BY run_at DESC LIMIT 10`
- 完善未绑定 DB 或参数错误时的优雅处理与 JSON 格式响应。

### 步骤 4：验证与测试
- 检查 `schema.sql` 完整性
- 检查 D1 执行输出结果
- TypeScript 语法/类型验证
