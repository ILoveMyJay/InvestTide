# StockScope Frontend Decoupling, Vite Build & E2E Survey 3 Analysis

## 1. Executive Summary

本报告对 StockScope 财经看板系统的 **R3 需求 (前端组件解耦、Vite 生产构建、Wrangler Pages 部署及 E2E 测试规划)** 进行了全面只读研判。
梳理了前端组件静态硬编码兜底现状、Vite 构建与 Wrangler 部署配置链条，并为 Tier 3（解耦与构建校验）和 Tier 4（全流程真实应用场景 E2E 测试）制定了标准化、规范化的测试用例规格说明书。

---

## 2. Frontend Component Decoupling & Hardcode Inventory Analysis

在 `src/components/events/*` 及 `src/pages/Events.jsx` 中，对硬编码兜底数据及 D1 / API 动态数据绑定情况进行了全面审查：

### 2.1 审查清单与问题定位

| 组件名称 | 文件路径 | 硬编码兜底数据现状 | 动态 API 绑定关系 | 优化与测试验证策略 |
| text | text | text | text | text |
| **FedWatchProbabilityPanel** | `src/components/events/FedWatchProbabilityPanel.jsx` | 存在 `defaultData` 硬编码 (降息25BP 78.5%, 2026-09-17) | 接收 `fedWatchData` prop | 当 `fedWatchData` 传入时优先使用；若为 null，验证是否有过度遮蔽动态 API 异常风险 |
| **PceTrackerPanel** | `src/components/events/PceTrackerPanel.jsx` | 存在 12 个月 `defaultPce` 数组兜底 | 接收 `pceData` prop (`pceData.length > 0 ? pceData : defaultPce`) | 验证 API 返回动态 `pceData` 时图表无缝渲染 D1/API 数据 |
| **ImpactRadarChart** | `src/components/events/ImpactRadarChart.jsx` | 存在 `defaultScores` 六维极坐标兜底数据 | 接收 `radarScores` prop | 验证六维受力指数能否由动态事件 `benefitedSectors` 或 API 关联计算 |
| **SectorTransmissionMatrix** | `src/components/events/SectorTransmissionMatrix.jsx` | 存在 `defaultBenefited` 板块列表兜底 | 接收 `benefitedSectors` prop | 验证选中的动态事件 `benefitedSectors` 能否正确驱动矩阵节点渲染 |
| **KrxForeignFlowTracker** | `src/components/events/KrxForeignFlowTracker.jsx` | 无静态假数据兜底，异步 fetch `/api/krx-flow` | 直接 fetch `/api/krx-flow` | 验证接口 HTTP 200 返回后数据正确解析并渲染月度净买卖额与芯片双雄持股率 |
| **EventTickerBanner** | `src/components/events/EventTickerBanner.jsx` | 无静态假数据兜底 | 并行 fetch `/api/events` 与 `/api/flash-news` | 验证无事件时隐藏跑马灯，有事件时正常轮播且跳转至 `/events` |
| **Events (页面级)** | `src/pages/Events.jsx` | 管理全局 state `data` | 调用 `fetchMarketEvents()` 聚合 API | 验证时间轴 `events`、财经日历 `calendar`、CapEx 柱状图 `annualCapExData` 全量解耦 |

---

## 3. Build & Cloudflare Pages Deployment Pipeline Analysis

### 3.1 Vite 架构与构建机制
- **构建工具**: Vite 6.1.0 (`@vitejs/plugin-react` v4.3.4)
- **入口逻辑**: `index.html` -> `src/main.jsx` -> `src/App.jsx`
- **构建脚本**: `package.json` 中的 `"build": "vite build"`
- **别名配置**: `vite.config.js` 配置 `@` 指向 `./src`
- **代理配置**: 本地开发阶段 `server.proxy['/api']` 代理至 `http://localhost:8788` (Wrangler dev)

### 3.2 Wrangler Cloudflare Pages 部署机制
- **配置文件**: Root 目录 `wrangler.jsonc`
- ** Pages 产物目录**: `"pages_build_output_dir": "./dist"`
- **D1 数据库绑定**: `"binding": "DB"`, `database_name`: `stockscope-db`, `database_id`: `f6a370fc-f012-4d97-8245-415f895c80f3`
- **部署指令**: `npx wrangler pages deploy ./dist --project-name=stockscope`
- **Functions 路由**: `functions/api/*` (`events.ts`, `dashboard.ts`, `flash-news.ts`, `krx-flow.ts`) 自动由 Cloudflare Pages Functions 托管并绑定 D1。

---

## 4. Tier 3 & Tier 4 E2E Test Suite Specification for R3

针对 R3 (前端解耦、构建与 Pages 部署) 制定以下标准化测试用例规格：

### 4.1 Tier 3: Frontend Decoupling & Build Integrity Test Specifications

#### **TC-R3-01: Zero TS/JSX Error Vite Production Build Verification**
- **Test ID**: `TC-R3-01`
- **Tier**: Tier 3 (Build & Code Hygiene Validation)
- **Target**: `package.json`, `vite.config.js`, `src/**/*`
- **Objective**: 验证执行 `npm run build` 可以在零 TypeScript / JSX 报错的前提下成功编译并输出 `./dist` 目录。
- **Pre-conditions**: 项目依赖包已安装 (`node_modules` 存在)。
- **Execution Steps**:
  1. 运行命令 `npm run build`
  2. 捕获进程退出码 (exit code) 与 stderr。
  3. 检查文件系统是否存在 `./dist/index.html` 及 `./dist/assets/` 下的 `.js` 与 `.css` Bundle。
- **Expected Results**:
  - Exit code 等于 `0`。
  - stderr 中无语法错误、类型丢失或未找到模块等 Fatal Error。
  - `./dist/index.html` 文件大小大于 0 字节，存在入口脚本引用。

#### **TC-R3-02: Component Dynamic API Payload Priority & Hardcode Cleanup Audit**
- **Test ID**: `TC-R3-02`
- **Tier**: Tier 3 (Decoupling & Contract Audit)
- **Target**: `FedWatchProbabilityPanel`, `PceTrackerPanel`, `ImpactRadarChart`, `SectorTransmissionMatrix`
- **Objective**: 验证当 API 传输动态数据时，前端组件完全优先使用 API 动态数据，且当动态数据传入时不被硬编码假数据覆盖或遮蔽。
- **Pre-conditions**: 组件挂载并注入测试 Mock Data。
- **Test Inputs**:
  - `fedWatchData = { meetingDate: '2026-10-29', cut25bp: 95.0, cut50bp: 3.0, holdRate: 2.0, comment: 'Dynamic FedWatch Test' }`
  - `pceData = [{ month: '26-07', corePceYoY: 2.1, target: 2.0 }]`
- **Expected Results**:
  - DOM 文本中渲染 `2026-10-29` 与 `95.0%`，不包含默认硬编码 `2026-09-17` 或 `78.5%`。
  - 图表 DOM 节点正确反映 2.1% 的 PCE 数值。

#### **TC-R3-03: Cloudflare Pages Deployment Artifact & Wrangler Schema Audit**
- **Test ID**: `TC-R3-03`
- **Tier**: Tier 3 (Deployment Spec Audit)
- **Target**: `wrangler.jsonc`, `dist/`
- **Objective**: 校验 `wrangler.jsonc` 配置文件合法性，确认 `pages_build_output_dir` 与 D1 数据库 `DB` 绑定配置无误。
- **Execution Steps**:
  1. 解析 `wrangler.jsonc` JSON 结构。
  2. 校验 `pages_build_output_dir === "./dist"`。
  3. 校验 `d1_databases` 包含 `binding: "DB"` 和 `database_name: "stockscope-db"`。
- **Expected Results**:
  - `wrangler.jsonc` 格式符合 Cloudflare Pages 规范，配置字段齐全。

---

### 4.2 Tier 4: Real-World Application End-to-End Test Specifications

#### **TC-R4-01: Full Page Navigation & Dynamic Data Rendering E2E Flow**
- **Test ID**: `TC-R4-01`
- **Tier**: Tier 4 (Real-World Application Scenario)
- **Target**: `/events` 页面及 `/api/events` 接口全链路
- **Objective**: 模拟真实用户访问 `http://localhost:3000/events`，验证页面 3 个 Tab 正常切换，`/api/events` 数据加载后，事件时间轴、财经日历、CapEx 柱状图无缝展示。
- **Pre-conditions**: 前端服务与 Pages API 服务正常启动。
- **Execution Steps**:
  1. 启动浏览器导航至 `/events`
  2. 监听网络请求 `/api/events` 返回 HTTP 200 OK 且包含 `events` 与 `calendar` 数组。
  3. 依次点击切换 Tab：「重大事件」、「7×24 实时快讯」、「看板数据」。
  4. 校验 DOM 元素中存在「全球重大事件时间轴与权威溯源」标题与动态事件卡片。
- **Expected Results**:
  - 无 Console Uncaught Error。
  - Tab 切换流畅，DOM 内容实时对应。
  - 动态事件卡片展示正向/负向影响 Tag 以及 L1/L2 官方源验证标识。

#### **TC-R4-02: End-to-End Data Pipeline Flow (Cron Ingestion -> D1 Persistence -> Pages API -> React Frontend)**
- **Test ID**: `TC-R4-02`
- **Tier**: Tier 4 (Full System E2E Pipeline)
- **Target**: Cron Worker + D1 Database + `/api/events` + React Timeline Component
- **Objective**: 验证重磅事件从自动抓取/提炼到 D1 入库，再到 Pages API 响应与前端渲染的全链路一致性。
- **Execution Steps**:
  1. 在 D1 数据库 `events` 表插入模拟高优先级事件（如 `id: 'evt-test-999'`, `relevance_score: 95`, `title: 'E2E Pipeline Test Event'`）。
  2. 前端触发 `loadEvents()` 或刷新页面。
  3. 验证 `/api/events` 响应中包含 `evt-test-999`。
  4. 验证前端时间轴第一条成功渲染 `E2E Pipeline Test Event`。
- **Expected Results**:
  - D1 数据修改后，前端页面无需重新构建即可自动呈现最新动态事件。

#### **TC-R4-03: Administrative Event CRUD UI & API Interoperability**
- **Test ID**: `TC-R4-03`
- **Tier**: Tier 4 (Interactive Application Flow)
- **Target**: `EventFormModal.jsx` -> `/api/events` (POST/PUT/DELETE)
- **Objective**: 验证管理员点击「添加事件」按钮，弹窗交互填写表单提交后，系统发起 POST 请求，表格/时间轴自动刷新新增项。
- **Execution Steps**:
  1. 点击页面右上角「添加事件」按钮。
  2. 验证 `EventFormModal` 弹窗打开。
  3. 填写标题 `E2E Mock Event`，选择分类 `ma`，影响 `positive`，评分 `5`，点击保存。
  4. 拦截 POST `/api/events`，验证 Payload。
  5. 验证弹窗关闭且时间轴刷新出新增事件。
- **Expected Results**:
  - 表单校验与提交流程顺畅，后端与前端 State 同步更新。

#### **TC-R4-04: Wrangler Pages Local Dev & Deployment Bundle Verification**
- **Test ID**: `TC-R4-04`
- **Tier**: Tier 4 (Deployment Integration Test)
- **Target**: `wrangler pages dev ./dist`
- **Objective**: 验证使用 Wrangler 模拟 Cloudflare Pages 生产环境时，前端 SPA 路由重定向 (`/events`, `/signals`) 与 `/api/*` Pages Functions 响应正常。
- **Execution Steps**:
  1. 执行 `npm run build`。
  2. 启动 `npx wrangler pages dev ./dist --port 8788`。
  3. HTTP 请求 `http://localhost:8788/api/events` 验证返回 JSON 数据。
  4. 浏览器访问 `http://localhost:8788/events` 验证页面正常加载不报 404。
- **Expected Results**:
  - 生产构建产物在 Cloudflare Pages 边缘环境中完美运行。

---

## 5. Summary & Handoff Preparation

本分析为 R3 前端解耦与构建部署及 E2E 测试提供了扎实的证据链与用例规格。后续测试实施团队与开发团队可直接依据上述规格开展自动化测试编写与 Pages 部署上线。
