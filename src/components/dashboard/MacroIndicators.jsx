import React, { useState, useEffect } from 'react';
import { Activity, TrendingUp, TrendingDown, RefreshCw, Percent, Users, DollarSign } from 'lucide-react';
import { LineChart, Line, ResponsiveContainer } from 'recharts';
import { fetchDashboardData } from '../../services/api';

function formatTimeAgo(timestamp) {
  if (!timestamp) return '';
  const now = new Date();
  const then = new Date(timestamp);
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  const diffHr = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHr / 24);

  if (diffMin < 1) return '刚刚';
  if (diffMin < 60) return `${diffMin}分钟前`;
  if (diffHr < 24) return `${diffHr}小时前`;
  return `${diffDay}天前`;
}

function ProbabilityBar({ label, value, color = 'primary' }) {
  const colorMap = {
    primary: 'bg-primary',
    green: 'bg-stock-up',
    gray: 'bg-muted-foreground/40',
  };
  const barColor = colorMap[color] || colorMap.primary;

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className="font-numeric font-bold text-foreground">{value != null ? `${value}%` : '—'}</span>
      </div>
      <div className="w-full h-2 bg-secondary rounded-full overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${Math.min(value || 0, 100)}%` }}
        />
      </div>
    </div>
  );
}

function Sparkline({ data, dataKey = 'value', color = '#6366f1' }) {
  if (!data || data.length === 0) return null;
  return (
    <div className="h-10 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          <Line
            type="monotone"
            dataKey={dataKey}
            stroke={color}
            strokeWidth={1.5}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MacroIndicators() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('macro');
      if (res && res.success) {
        setData(res.data || res);
      } else if (res && typeof res === 'object') {
        setData(res);
      } else {
        setData(null);
      }
    } catch (err) {
      console.error('Failed to load macro data', err);
      setError('加载宏观数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const fedWatch = data?.fedWatch || {};
  const pce = data?.pce || {};
  const cpi = data?.cpi || {};
  const unemployment = data?.unemployment || {};

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 pb-4">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <Activity className="w-4.5 h-4.5" />
          </div>
          <h2 className="text-lg font-bold text-foreground">🌐 宏观经济指标</h2>
        </div>
        <div className="flex items-center space-x-2">
          {data?.lastUpdated && (
            <span className="text-[10px] text-muted-foreground">
              最后更新: {formatTimeAgo(data.lastUpdated)}
            </span>
          )}
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center px-3 py-1.5 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-xs font-medium text-muted-foreground transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
            {loading ? '加载中...' : '刷新'}
          </button>
        </div>
      </div>

      {/* Loading */}
      {loading && !data && (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在加载宏观数据...</p>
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
          <p className="text-sm text-muted-foreground">暂无宏观数据</p>
        </div>
      )}

      {data && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* 1. CME FedWatch */}
          <div className="rounded-xl bg-secondary/40 border border-border/60 p-4 space-y-3 hover:border-primary/40 transition-colors">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <DollarSign className="w-4 h-4 text-primary" />
                <span className="text-sm font-bold text-foreground">CME FedWatch</span>
              </div>
              {fedWatch.meetingDate && (
                <span className="text-[10px] text-muted-foreground">
                  下次会议: {fedWatch.meetingDate}
                </span>
              )}
            </div>

            <div className="space-y-2.5">
              <ProbabilityBar label="降25bp" value={fedWatch.cut25bp} color="green" />
              <ProbabilityBar label="降50bp" value={fedWatch.cut50bp} color="green" />
              <ProbabilityBar label="不变" value={fedWatch.hold} color="gray" />
              {fedWatch.hike25bp != null && fedWatch.hike25bp > 0 && (
                <ProbabilityBar label="加25bp" value={fedWatch.hike25bp} color="gray" />
              )}
            </div>
          </div>

          {/* 2. Core PCE */}
          <div className="rounded-xl bg-secondary/40 border border-border/60 p-4 space-y-3 hover:border-primary/40 transition-colors">
            <div className="flex items-center space-x-2">
              <Percent className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold text-foreground">核心 PCE</span>
            </div>

            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-numeric font-bold text-foreground">
                  {pce.latest != null ? `${pce.latest}%` : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  目标: 2.0%
                </p>
              </div>
              <div className="w-24">
                <Sparkline data={pce.trend} dataKey="value" color="#6366f1" />
              </div>
            </div>

            {pce.previous != null && (
              <div className="flex items-center space-x-1.5 text-xs">
                <span className="text-muted-foreground">前值:</span>
                <span className="font-numeric font-bold text-foreground">{pce.previous}%</span>
                {pce.latest != null && pce.previous != null && (
                  pce.latest > pce.previous
                    ? <TrendingUp className="w-3 h-3 text-stock-down" />
                    : pce.latest < pce.previous
                      ? <TrendingDown className="w-3 h-3 text-stock-up" />
                      : null
                )}
              </div>
            )}
          </div>

          {/* 3. CPI */}
          <div className="rounded-xl bg-secondary/40 border border-border/60 p-4 space-y-3 hover:border-primary/40 transition-colors">
            <div className="flex items-center space-x-2">
              <TrendingUp className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold text-foreground">CPI 通胀率</span>
            </div>

            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-numeric font-bold text-foreground">
                  {cpi.latest != null ? `${cpi.latest}%` : '—'}
                </p>
              </div>
              {cpi.latest != null && cpi.previous != null && (
                <div className="flex items-center space-x-1 text-xs">
                  {cpi.latest > cpi.previous
                    ? <TrendingUp className="w-4 h-4 text-stock-down" />
                    : cpi.latest < cpi.previous
                      ? <TrendingDown className="w-4 h-4 text-stock-up" />
                      : null
                  }
                </div>
              )}
            </div>

            <div className="flex items-center space-x-1.5 text-xs">
              <span className="text-muted-foreground">前值:</span>
              <span className="font-numeric font-bold text-foreground">
                {cpi.previous != null ? `${cpi.previous}%` : '—'}
              </span>
            </div>
          </div>

          {/* 4. Unemployment Rate */}
          <div className="rounded-xl bg-secondary/40 border border-border/60 p-4 space-y-3 hover:border-primary/40 transition-colors">
            <div className="flex items-center space-x-2">
              <Users className="w-4 h-4 text-primary" />
              <span className="text-sm font-bold text-foreground">失业率</span>
            </div>

            <div className="flex items-end justify-between">
              <div>
                <p className="text-2xl font-numeric font-bold text-foreground">
                  {unemployment.latest != null ? `${unemployment.latest}%` : '—'}
                </p>
              </div>
              {unemployment.latest != null && unemployment.previous != null && (
                <div className="flex items-center space-x-1 text-xs">
                  {unemployment.latest > unemployment.previous
                    ? <TrendingUp className="w-4 h-4 text-stock-down" />
                    : unemployment.latest < unemployment.previous
                      ? <TrendingDown className="w-4 h-4 text-stock-up" />
                      : null
                  }
                </div>
              )}
            </div>

            <div className="flex items-center space-x-1.5 text-xs">
              <span className="text-muted-foreground">前值:</span>
              <span className="font-numeric font-bold text-foreground">
                {unemployment.previous != null ? `${unemployment.previous}%` : '—'}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
