import React, { useState, useEffect } from 'react';
import { TrendingUp, TrendingDown, ArrowUpRight, ArrowDownRight, RefreshCw, BarChart3 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Cell, ReferenceLine } from 'recharts';
import { fetchDashboardData } from '../../services/api';

function getSignalConfig(netPosition) {
  if (netPosition > 0) {
    return {
      label: '净多头',
      className: 'bg-stock-up/15 text-stock-up border-stock-up/30',
    };
  }
  if (netPosition < 0) {
    return {
      label: '净空头',
      className: 'bg-stock-down/15 text-stock-down border-stock-down/30',
    };
  }
  return {
    label: '中性',
    className: 'bg-secondary text-muted-foreground border-border',
  };
}

function getAnalysisText(contract) {
  if (!contract) return null;
  const { netPosition, longChange, shortChange } = contract;

  if (netPosition < 0 && longChange > 0) {
    return {
      text: '空头主导但多头增仓，可能为对冲而非单边看空',
      className: 'text-amber-500',
    };
  }
  if (netPosition > 0 && longChange > 0) {
    return {
      text: '多头持续增仓，看多信号明确',
      className: 'text-stock-up',
    };
  }
  if (netPosition < 0 && shortChange > 0) {
    return {
      text: '空头持续加仓，看空信号增强',
      className: 'text-stock-down',
    };
  }
  if (netPosition > 0 && longChange < 0) {
    return {
      text: '多头主导但有所减仓，关注趋势变化',
      className: 'text-amber-500',
    };
  }
  return {
    text: '持仓变化不明显，暂无明确方向信号',
    className: 'text-muted-foreground',
  };
}

function formatNumber(num) {
  if (num === null || num === undefined) return '—';
  return Number(num).toLocaleString();
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload || !payload.length) return null;
  const val = payload[0].value;
  return (
    <div className="rounded-xl bg-card border border-border px-3 py-2 shadow-lg text-xs">
      <p className="text-muted-foreground mb-1">{label}</p>
      <p className={`font-numeric font-bold ${val >= 0 ? 'text-stock-up' : 'text-stock-down'}`}>
        净持仓: {formatNumber(val)}
      </p>
    </div>
  );
};

export function FuturesPositioning() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('futures');
      if (res && res.success) {
        setData(res.data || res);
      } else if (res && res.contracts) {
        setData(res);
      } else {
        setData(null);
      }
    } catch (err) {
      console.error('Failed to load futures data', err);
      setError('加载期货持仓数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const contracts = data?.contracts || [];
  const trendData = data?.trendData || [];

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 pb-4">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <BarChart3 className="w-4.5 h-4.5" />
          </div>
          <h2 className="text-lg font-bold text-foreground">📈 中信期货多空持仓</h2>
        </div>
        <button
          onClick={loadData}
          disabled={loading}
          className="flex items-center px-3 py-1.5 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-xs font-medium text-muted-foreground transition-all"
        >
          <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
          {loading ? '加载中...' : '刷新'}
        </button>
      </div>

      {/* Loading */}
      {loading && !data && (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在加载期货持仓...</p>
          </div>
        </div>
      )}

      {/* Error */}
      {error && !loading && (
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      )}

      {/* Empty */}
      {!loading && !data && !error && (
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-muted-foreground">暂无期货持仓数据</p>
        </div>
      )}

      {data && (
        <>
          {/* Contract Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {contracts.map((contract) => {
              const signal = getSignalConfig(contract.netPosition);
              const analysis = getAnalysisText(contract);

              return (
                <div
                  key={contract.code}
                  className="rounded-xl bg-secondary/40 border border-border/60 p-4 space-y-3 hover:border-primary/40 transition-colors"
                >
                  {/* Contract Code & Signal */}
                  <div className="flex items-center justify-between">
                    <span className="text-base font-bold text-foreground">{contract.code}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${signal.className}`}>
                      {signal.label}
                    </span>
                  </div>

                  {/* Long / Short / Net */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">多单</span>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-numeric font-bold text-foreground">{formatNumber(contract.longPosition)}</span>
                        {contract.longChange !== 0 && (
                          <span className={`inline-flex items-center text-[10px] font-bold ${
                            contract.longChange > 0 ? 'text-stock-up' : 'text-stock-down'
                          }`}>
                            {contract.longChange > 0
                              ? <ArrowUpRight className="w-2.5 h-2.5" />
                              : <ArrowDownRight className="w-2.5 h-2.5" />
                            }
                            {Math.abs(contract.longChange)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted-foreground">空单</span>
                      <div className="flex items-center space-x-1.5">
                        <span className="font-numeric font-bold text-foreground">{formatNumber(contract.shortPosition)}</span>
                        {contract.shortChange !== 0 && (
                          <span className={`inline-flex items-center text-[10px] font-bold ${
                            contract.shortChange > 0 ? 'text-stock-up' : 'text-stock-down'
                          }`}>
                            {contract.shortChange > 0
                              ? <ArrowUpRight className="w-2.5 h-2.5" />
                              : <ArrowDownRight className="w-2.5 h-2.5" />
                            }
                            {Math.abs(contract.shortChange)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-1 border-t border-border/40">
                      <span className="text-muted-foreground font-semibold">净持仓</span>
                      <span className={`font-numeric font-bold ${
                        contract.netPosition > 0 ? 'text-stock-up' : contract.netPosition < 0 ? 'text-stock-down' : 'text-foreground'
                      }`}>
                        {contract.netPosition > 0 ? '+' : ''}{formatNumber(contract.netPosition)}
                      </span>
                    </div>
                  </div>

                  {/* Analysis */}
                  {analysis && (
                    <p className={`text-[10px] leading-relaxed ${analysis.className}`}>
                      💡 {analysis.text}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* 7-Day Net Position Trend Chart */}
          {trendData.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-bold text-foreground">7日净持仓趋势</h3>
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trendData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.12} />
                    <XAxis
                      dataKey="date"
                      stroke="#888888"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#888888"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <Tooltip content={<CustomTooltip />} />
                    <ReferenceLine y={0} stroke="#555" strokeDasharray="3 3" />
                    <Bar dataKey="netPosition" radius={[4, 4, 0, 0]} maxBarSize={32}>
                      {trendData.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={entry.netPosition >= 0 ? 'var(--color-stock-up, #22c55e)' : 'var(--color-stock-down, #ef4444)'}
                          fillOpacity={0.85}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
