# InvestTide 观潮 — 宏观大潮与智能投资量化终端

<div align="center">

**识宏观大潮，察资金暗涌**

*融合全球宏观周期、科技资本开支、产业链传导、DDE 主力控盘与量化拐点信号的现代化智能投资终端。*

[线上演示环境](https://stock.stillfantasy.us.ci) · [GitHub 仓库](https://github.com/ILoveMyJay/stockscope)

</div>

---

## 🌟 核心特色与产品矩阵

### 1. 🌊 全球宏观大潮与催化剂雷达 (`/events`)
- **宏观周期透镜**：美联储 FOMC 利率决议概率跟踪、PCE/CPI 通胀核心指标、韩国综合半导体外资净流向跟踪。
- **科技巨头 CapEx 晴雨表**：微软、谷歌、Meta、亚马逊全球 AI/云计算资本开支深度图表与产业链拉动测算。
- **宏观 ⇄ 个股双向穿透**：重大宏观政策与科技事件支持点击关联标的一键直达个股走势，支持快捷一键加自选。

### 2. ⚡ DDE 主力资金与控盘评级 (`/stock/:symbol`)
- **主力大单净量 (DDX/DDY/DDZ)**：盘中 Level-2 实时主力大单资金流向估算，红涨绿跌直观展现筹码博弈。
- **多日滑动平滑控盘评级**：结合 3日/5日 累计 DDX 与 10日飘红天数加权算法，消除单日微幅震荡干扰，科学量化控盘状态（高控盘 / 增仓 / 洗盘 / 出货）。
- **多市场智能呈现**：A 股标的呈现专业 DDE 资金流，美股与全球标的无缝切换为 Reddit / X 社交舆情多空雷达。

### 3. 🎯 策略信号与自选股雷达 (`/signals`)
- **自选股池定向扫描**：专注扫描用户持仓与关注标的，支持自定义分组过滤（全部 / 重点 / 观察）。
- **时间跨度灵活调节**：支持近 15 天、近 30 天、近 60 天多档量化扫描。
- **精选策略库**：TD9 神奇九转序列、均线多头排列、放量突破等经典胜率策略。

### 4. 📊 交互式专业级 K 线图表
- **沉浸式交互控制**：默认滚轮顺畅滚动整个网页，按住 `Ctrl` + 滚轮按需精准缩放，按住 `空格键 (Space)` 拖拽自由平移画布。
- **多源高可用引擎**：东方财富、新浪财经、腾讯证券与 Yahoo Finance 边缘自动熔断与降级，保障 100% 毫秒级秒开。

---

## 🏗️ 技术架构

- **前端架构**：React 18 + Vite + Tailwind CSS + Lucide React + Recharts + KLineCharts
- **边缘算力**：Cloudflare Pages Functions + Cloudflare Workers (Edge Cron)
- **数据库**：Cloudflare D1 (Serverless Distributed SQLite)
- **调度引擎**：Cron Worker 每 30 分钟全网采集、清洗快讯与宏观指标入库

---

## 🚀 快速启动

```bash
# 1. 安装依赖
npm install

# 2. 启动本地开发服务
npm run dev

# 3. 生产环境构建
npm run build

# 4. 运行端到端自动化测试
npm run test:e2e
```
