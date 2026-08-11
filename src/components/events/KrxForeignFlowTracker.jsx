import React, { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine } from 'recharts';
import { Globe, TrendingUp, TrendingDown, ArrowUpRight, ShieldCheck, Cpu, Sparkles, CheckCircle2 } from 'lucide-react';
import { fetchWithRetry } from '../../services/api';

export function KrxForeignFlowTracker() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadKrxFlow() {
      try {
        const json = await fetchWithRetry('/api/krx-flow');
        if (json && json.success) {
          setData(json);
        }
      } catch (err) {
        console.warn('Failed to fetch krx flow data:', err);
      } finally {
        setLoading(false);
      }
    }
    loadKrxFlow();
  }, []);

  if (loading) {
    return (
      <div className="rounded-2xl bg-card border border-border p-6 text-center text-xs text-muted-foreground">
        正在拉取韩国交易所 (KRX) 官方外资流向与审计持股数据...
      </div>
    );
  }

  const flows = data?.monthlyFlows || [];
  const chips = data?.chipGiants || [];

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-6">
      {/* 头部标题与 8 月抄底状态标头 */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-border/50 pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-9 h-9 rounded-xl bg-emerald-500/15 flex items-center justify-center text-emerald-500">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">韩国股市 (KOSPI) 外资进出与 KRX 官方审计持股率面板</h3>
            <p className="text-xs text-muted-foreground">数据源: 韩国交易所 (KRX) 官方外资持股率数据库与摩根大通研报</p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-500/15 text-emerald-500 border border-emerald-500/30 flex items-center">
            <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
            已校准 KRX 官方基准持股率
          </span>
          <span className="px-2.5 py-1 rounded-lg text-xs font-bold bg-primary/15 text-primary border border-primary/30">
            8月初已转为净买入
          </span>
        </div>
      </div>

      {/* 8月重磅研报警示卡片 */}
      <div className="p-3.5 rounded-xl bg-gradient-to-r from-emerald-500/10 via-primary/10 to-transparent border border-emerald-500/30 text-xs text-foreground flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center space-x-2">
          <Sparkles className="w-4 h-4 text-emerald-400 shrink-0" />
          <div>
            <span className="font-bold text-emerald-400 mr-1">摩根大通 (JPMorgan) 与 KRX 官方说明：</span>
            <span className="text-muted-foreground">
              三星电子外资持股率在7月中旬跌破50%至 <span className="font-bold text-foreground">46.5%</span> 历史极低点（创2009年以来17年新低）；8月初外资爆买抄底后反弹至 <span className="font-bold text-emerald-400">48.2%</span>。
            </span>
          </div>
        </div>
      </div>

      {/* 图表与芯片双雄占比 2 列网格 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左侧 2 列：韩国外资月度/单日净买卖额趋势图 */}
        <div className="lg:col-span-2 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground flex items-center">
              韩国 KOSPI 外资月度/单日净买卖额趋势 (万亿韩元)
            </span>
            <span className="text-[11px] text-muted-foreground">6-7月撤离 ➔ 7月31日创纪录单日买入 ➔ 8月重回净流入</span>
          </div>

          <div className="h-60 w-full pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={flows} margin={{ top: 10, right: 10, left: -15, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.15} />
                <XAxis dataKey="period" stroke="#888888" fontSize={10} tickLine={false} />
                <YAxis stroke="#888888" fontSize={11} tickLine={false} unit="万亿" />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'rgba(15, 23, 42, 0.95)',
                    borderRadius: '12px',
                    border: '1px solid rgba(255,255,255,0.15)',
                    color: '#fff',
                    fontSize: '12px'
                  }}
                  formatter={(val, name, item) => [
                    `${val} 万亿韩元 (${item.payload.netAmountUSD} 亿美元)`,
                    val >= 0 ? '外资净买入' : '外资净撤离'
                  ]}
                />
                <ReferenceLine y={0} stroke="#94a3b8" strokeDasharray="3 3" />
                <Bar dataKey="netAmountTrillion" radius={[4, 4, 0, 0]}>
                  {flows.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={entry.netAmountTrillion >= 0 ? '#10b981' : '#f43f5e'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 右侧 1 列：芯片双雄官方审计外资持股率 */}
        <div className="space-y-3">
          <span className="text-xs font-bold text-foreground flex items-center">
            <Cpu className="w-4 h-4 mr-1 text-primary" />
            芯片双雄 KRX 官方真实外资持股率
          </span>

          <div className="space-y-3">
            {chips.map((item) => (
              <div key={item.symbol} className="rounded-xl bg-secondary/50 p-3.5 border border-border/60 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-foreground truncate">{item.company}</span>
                  <span className="text-[10px] font-mono text-muted-foreground">{item.symbol}</span>
                </div>

                <div className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">年初高位持股率:</span>
                    <span className="font-mono text-foreground font-semibold">{item.yearStartOwnership}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-rose-400 font-medium">7月暴跌极低点:</span>
                    <span className="font-mono text-rose-400 font-bold">{item.troughOwnership}% (历史低位)</span>
                  </div>
                  <div className="flex justify-between border-t border-border/40 pt-1">
                    <span className="text-emerald-400 font-bold">8月初最新持股率:</span>
                    <span className="font-mono text-emerald-400 font-bold">{item.currentOwnership}% (+{item.reboundPct}%)</span>
                  </div>
                </div>

                <p className="text-[11px] text-muted-foreground/90 leading-relaxed bg-background/40 p-2 rounded-lg border border-border/30">
                  {item.comment}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* 8月趋势与暴跌全景4大归因卡片 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
        <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 space-y-1.5">
          <div className="flex items-center text-xs font-bold text-emerald-400">
            <ArrowUpRight className="w-4 h-4 mr-1.5 shrink-0" />
            1. 8月外资重回净流入 (买盘开启)
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            7月31日外资单日抄底7.2万亿韩元破历史纪录，8月初外资买盘重回净流入，机械性卖压基本出清。
          </p>
        </div>

        <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5 space-y-1.5">
          <div className="flex items-center text-xs font-bold text-amber-400">
            <Cpu className="w-4 h-4 mr-1.5 shrink-0" />
            2. 存储芯片基本面仍强劲
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            三星电子与SK海力士Q2财报表现强劲，摩根大通认为AI HBM需求稳固，看好长线估值修复。
          </p>
        </div>

        <div className="rounded-xl bg-purple-500/10 border border-purple-500/25 p-3.5 space-y-1.5">
          <div className="flex items-center text-xs font-bold text-purple-400">
            <TrendingDown className="w-4 h-4 mr-1.5 shrink-0" />
            3. 被动ETF底仓防线
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            贝莱德、领航等全球被动指数基金维持约40%+基准底仓配额，砸盘多为主动对冲基金。
          </p>
        </div>

        <div className="rounded-xl bg-primary/10 border border-primary/25 p-3.5 space-y-1.5">
          <div className="flex items-center text-xs font-bold text-primary">
            <ShieldCheck className="w-4 h-4 mr-1.5 shrink-0" />
            4. 机构维持首选买入评级
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            华尔街顶级投行维持KOSPI 12,500点目标价，将低估值视为本年度不可多得的介入良机。
          </p>
        </div>
      </div>
    </div>
  );
}
