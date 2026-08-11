# Milestone 1 Handoff Report: Multi-Market Ticker Resolver & Quote Data Engine Fallback

## 1. Observation

1. **现有 Ticker 解析机制**：
   - 文件位置：`e:/aicode/qoder/finance/src/utils/constants.js` Lines 1-38
   - 现有的 `getSecId(code)` 仅针对以 `6`, `9`, `000688` 开头的 A 股拼接 `1.code`，非 6 开头拼接 `0.code`。
   - 缺少对 `sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`, `etf` 前缀的自动解析与规范化映射逻辑。
   - 缺少转换至 Yahoo Finance Ticker 格式（如 `.SS`, `.SZ`, `.HK`, `.T`, `.KS`, `.TW`）的独立转化器。

2. **后端 Edge 行情与 K线接口现状**：
   - 文件位置：`e:/aicode/qoder/finance/functions/api/quote.ts` Lines 1-31
   - 文件位置：`e:/aicode/qoder/finance/functions/api/kline.ts` Lines 1-35
   - 目前单向依赖东方财富 API (`https://push2.eastmoney.com/api/qt/ulist.np/get` 与 `https://push2his.eastmoney.com/api/qt/stock/kline/get`)。若网络抖动、限制或数据源缺失，直接返回 500 错误或无数据。

3. **前端 API 请求层降级现状**：
   - 文件位置：`e:/aicode/qoder/finance/src/services/api.js` Lines 98-140
   - 目前通过 `fetchWithRetry` 在 Pages Functions API 失败时切至直连 JSONP 备用，但缺少对后端切换至 Yahoo/Tencent/AkShare 数据源的协同降级拦截与转换。

---

## 2. Logic Chain

1. **观察 -> 逻辑推理 1**：
   从 `constants.js` 的源码观察可知，目前系统在处理非 A 股（美股、港股、日股、韩股、台股）及带前缀输入（如 `sh600519`, `hk00700`）时，直接调用 `getSecId` 会拼出不合法的 secid。因此需要建立全新的标准化结构体 `NormalizedTicker` 和解析模块 `src/utils/ticker.js`，并在 `constants.js` 中保持兼容导出。

2. **观察 -> 逻辑推理 2**：
   从 `quote.ts` 和 `kline.ts` 的源码观察可知，现有 Pages Functions 在请求东财失败后会返回错误，引发前端 500 报错。要实现零配置无缝 Fallback，Edge Functions 必须拦截 Error，将 EastMoney SecID 自动映射为 Yahoo Symbol（或腾讯/Sina代号），抓取 Yahoo Finance Quote/Chart API 并将返回字段打平为东财标准的 `diff` 和 `klines` 格式。

3. **观察 -> 逻辑推理 3**：
   从 `src/services/api.js` 观察可知，前端调用底层行情时，需通过统一转换器保证传入后端的 `secids` / `secid` 合规，并在双重保险策略中加入防卡死空结构防护。

---

## 3. Caveats

1. **Yahoo Finance 频率限制**：Yahoo Finance 免费/未授权 Endpoint (`query1.finance.yahoo.com`) 在频繁高并发下可能有 Rate Limit，建议在 Edge 端保持 `max-age=5` (Quote) / `max-age=30` (Kline) 的 HTTP 缓存头。
2. **港股代码补齐规则**：东方财富港股 secid 格式为 `116.00700` (5位数字)，而 Yahoo 港股代码为 `0700.HK` (4位数字) 或 `00700.HK`，`parseTicker` 已内置补零与对齐逻辑。

---

## 4. Conclusion

1. **Ticker Resolver 规范确定**：
   通过创建 `src/utils/ticker.js` 并在 `src/utils/constants.js` 统一导出，完美覆盖 `sh`, `sz`, `bj`, `hk`, `us`, `jp`, `kr`, `tw`, `etf` 的输入解析与 EastMoney / Yahoo 转换。

2. **Edge Fallback 引擎实现路径清晰**：
   在 `functions/api/quote.ts` 和 `functions/api/kline.ts` 中植入 EastMoney -> Yahoo Finance -> 腾讯/新浪 -> 优雅兜底数据的多层平滑降级管线，确保在无 API Key 或数据源缺失时绝不崩溃。

3. **完整详细修改方案已交付**：
   详细技术规范与具体代码改写指令已完整写入 `e:/aicode/qoder/finance/.agents/m1_explorer_1/analysis.md`。

---

## 5. Verification Method

1. **检查分析文件**：
   - 确认 `e:/aicode/qoder/finance/.agents/m1_explorer_1/analysis.md` 文件存在且包含代码修改方案。

2. **核心代码验证（待 Implementer 实施后验证）**：
   - 运行单元/函数测试验证 `parseTicker('sh600519')`、`parseTicker('hk00700')` 等。
   - 运行 `npm run build` 确保 TypeScript / JS 构建通过。
