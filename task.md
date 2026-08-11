# Task: D1 Schema Update + Dashboard API

- [x] 1. 更新 `schema.sql`，在末尾追加 5 张新表定义
- [x] 2. 执行 5 个 D1 远程数据库建表命令 (`npx wrangler d1 execute stockscope-db --remote`)
- [x] 3. 创建 `functions/api/dashboard.ts` 接口，实现按 type 查询 5 种数据
- [x] 4. 验证接口逻辑与数据库迁移结果
