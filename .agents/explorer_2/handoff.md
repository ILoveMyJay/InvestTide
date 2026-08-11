# Handoff Report — Explorer 2 (Technical Survey of D1 & DDE Indicators)

## 1. Observation

1. **Cloudflare D1 数据库配置**:
   - `e:/aicode/qoder/finance/wrangler.jsonc` (第 6-12 行):
     ```json
     "d1_databases": [
       {
         "binding": "DB",
         "database_name": "stockscope-db",
         "database_id": "f6a370fc-f012-4d97-8245-415f895c80f3"
       }
     ]
     ```
   - `e:/aicode/qoder/finance/cron-worker/wrangler.toml` (第 8-11 行):
     ```toml
     [[d1_databases]]
     binding = "DB"
     database_name = "stockscope-db"
     database_id = "f6a370fc-f012-4d97-8245-415f895c80f3"
     ```
   - `e:/aicode/qoder/finance/schema.sql`: 包含了 `users`, `watchlist`, `user_settings`, `events`, `calendar_events`, `auto_events`, `macro_indicators`, `earnings_tracker`, `futures_positioning`, `cron_logs` 共 9 张表的创建语句。目前全库及 `schema.sql` 中**未找到** `fund_flow_daily` 和 `dde_indicators` 表的定义。

2. **后端 API 与 Cron Worker 逻辑现状**:
   - `e:/aicode/qoder/finance/functions/api/flow.ts` (第 1-30 行): 仅透传代理东方财富 `https://push2his.eastmoney.com/api/qt/stock/fflow/daykline/get` 接口，无任何 D1 数据库持久化逻辑。
   - `e:/aicode/qoder/finance/cron-worker/src/index.ts` (第 380-420 行): 实现了定时任务 Pipeline，写入 `auto_events`, `futures_positioning`, `earnings_tracker`, `macro_indicators` 等表，但尚未包含 DDE 及资金流向的采集与计算逻辑。

3. **前端资金流及 K 线现状**:
   - `e:/aicode/qoder/finance/src/services/eastmoney.js` (第 70-83 行): 包含 `parseFundFlow` 解析函数，解析出 `mainInflow`, `superLarge`, `large`, `medium`, `small` 字段。
   - `e:/aicode/qoder/finance/src/components/stock/FundFlowDetail.jsx`: 目前仅以简单柱状图展示近 7 日主力资金流动，缺乏 K 线正下方的 DDX 飘红/飘绿双色柱状走势图。

---

## 2. Logic Chain

1. **从 Observation 1 得出**: 项目已在 Cloudflare Pages Functions 与 Cron Worker 配置文件中完成了 D1 数据库 `stockscope-db` 的绑定声明，Binding 名称统一为 `DB`。因此在后端 TypeScript/JavaScript 代码中可直接使用 `env.DB` 发起 D1 读写。但目前 `schema.sql` 缺少 `fund_flow_daily` 和 `dde_indicators` 表，需要提供明确的 SQL DDL 规范。
2. **从 Observation 2 得出**: 目前的数据流是全前端实时直连/代理拉取，缺乏 D1 持久化存储。为了实现全市场主力爆买 Top20 榜单和 DDE 连续飘红选股信号，必须在后端 (Cron Worker 或 Pages Functions) 增加计算与 D1 写入动作。
3. **从 Observation 3 与需求规范得出**:
   - 单笔订单划分规则明确为：超大单 (>100万)、大单 (20-100万)、中单 (4-20万)、小单 (<4万)；主力资金 = 超大单 + 大单。
   - DDE 指标（DDX、DDY、主力资金净占比）可通过 `(超大单净额 + 大单净额) / 自由流通市值 * 100` 及历史连红天数精确计算，并映射主力控盘评级。

---

## 3. Caveats

- **API 数据覆盖度**: 东方财富开源接口主要覆盖 A 股标的，港股/美股的 DDE 及逐笔订单数据取决于数据源，如果美股/港股缺乏逐笔大单数据，需降级使用主力净买入占比代替。
- **未修改生产代码**: 本次探索为 Pure Read-Only Survey，未修改任何应用功能代码，所有成果与架构设计均已写入 `analysis.md` 和 `handoff.md`。

---

## 4. Conclusion

1. **Cloudflare D1 配置完备**: wrangler 配置已绑定 ID 为 `f6a370fc-f012-4d97-8245-415f895c80f3` 的 `stockscope-db` 数据库。
2. **Schema 补全方案明确**: 需在 `schema.sql` 中新增 `fund_flow_daily` (存储原始分层资金流) 和 `dde_indicators` (存储计算后的 DDX/DDY/控盘评级) 表。
3. **计算公式与逻辑定型**: 确定了超大单(>100w)、大单(20-100w)分类，及 DDX (大单净量)、DDY (涨跌动因)、主力占比、控盘评级的量化算法。
4. **架构升级路径清晰**: 建议在 `cron-worker` 增加交易日收盘后的 DDE 增量计算与 D1 写入，在 Pages Functions API 增加 `GET /api/dde` 与 `GET /api/dashboard?type=dde_top` 查询接口。

---

## 5. Verification Method

1. **检查文件产出**:
   - 验证 `e:/aicode/qoder/finance/.agents/explorer_2/analysis.md` 是否存在且内容完整。
   - 验证 `e:/aicode/qoder/finance/.agents/explorer_2/handoff.md` 是否存在且符合 5 组件格式。
2. **验证 D1 配置文件**:
   - 检查 `wrangler.jsonc` 包含 `"binding": "DB"`。
   - 检查 `cron-worker/wrangler.toml` 包含 `[[d1_databases]] binding = "DB"`。
3. **验证系统建表与编译**:
   - 运行 `npx wrangler d1 execute stockscope-db --file=./schema.sql --local` 验证 SQL 语法正确性。
   - 运行 `npm run build` 确保项目构建无错误。
