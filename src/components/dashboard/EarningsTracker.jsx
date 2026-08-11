import React, { useState, useEffect } from 'react';
import { Calendar, TrendingUp, TrendingDown, Clock, RefreshCw } from 'lucide-react';
import { fetchDashboardData } from '../../services/api';

const STATUS_CONFIG = {
  upcoming: {
    label: '即将发布',
    icon: '⏳',
    className: 'bg-amber-500/15 text-amber-500 border-amber-500/30',
  },
  beat: {
    label: 'Beat',
    icon: '✅',
    className: 'bg-stock-up/15 text-stock-up border-stock-up/30',
  },
  miss: {
    label: 'Miss',
    icon: '❌',
    className: 'bg-stock-down/15 text-stock-down border-stock-down/30',
  },
  reported: {
    label: '已发布',
    icon: '✅',
    className: 'bg-blue-500/15 text-blue-500 border-blue-500/30',
  },
};

function getDaysUntil(dateStr) {
  if (!dateStr) return null;
  const target = new Date(dateStr);
  const now = new Date();
  const diff = Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  return diff;
}

function formatEpsValue(val) {
  if (val === null || val === undefined || val === '') return '—';
  return `$${Number(val).toFixed(2)}`;
}

function formatRevenueValue(val) {
  if (val === null || val === undefined || val === '') return '—';
  const num = Number(val);
  if (num >= 1e9) return `$${(num / 1e9).toFixed(1)}B`;
  if (num >= 1e6) return `$${(num / 1e6).toFixed(0)}M`;
  return `$${num}`;
}

export function EarningsTracker() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('earnings');
      if (res && res.success && Array.isArray(res.data)) {
        setData(res.data);
      } else if (res && Array.isArray(res)) {
        setData(res);
      } else {
        setData([]);
      }
    } catch (err) {
      console.error('Failed to load earnings data', err);
      setError('加载财报数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border/50 pb-4">
        <div className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-primary/15 flex items-center justify-center text-primary">
            <Calendar className="w-4.5 h-4.5" />
          </div>
          <h2 className="text-lg font-bold text-foreground">📊 科技巨头财报追踪</h2>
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

      {/* Loading State */}
      {loading && data.length === 0 && (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-3 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在加载财报数据...</p>
          </div>
        </div>
      )}

      {/* Error State */}
      {error && !loading && (
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      )}

      {/* Earnings Table */}
      {!loading && data.length === 0 && !error && (
        <div className="flex items-center justify-center py-8">
          <p className="text-sm text-muted-foreground">暂无财报数据</p>
        </div>
      )}

      {data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground font-semibold bg-secondary/30">
                <th className="p-3">公司</th>
                <th className="p-3">财报日期</th>
                <th className="p-3 text-right">EPS预期</th>
                <th className="p-3 text-right">EPS实际</th>
                <th className="p-3 text-right">营收预期</th>
                <th className="p-3 text-right">营收实际</th>
                <th className="p-3 text-center">状态</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {data.map((item) => {
                const statusCfg = STATUS_CONFIG[item.status] || STATUS_CONFIG.upcoming;
                const daysUntil = item.status === 'upcoming' ? getDaysUntil(item.earningsDate) : null;
                const epsBeat = item.epsActual !== null && item.epsActual !== undefined && item.epsEstimate !== null
                  ? item.epsActual > item.epsEstimate
                  : null;
                const revBeat = item.revenueActual !== null && item.revenueActual !== undefined && item.revenueEstimate !== null
                  ? item.revenueActual > item.revenueEstimate
                  : null;

                return (
                  <tr key={item.symbol} className="hover:bg-secondary/40 transition-colors">
                    {/* Company */}
                    <td className="p-3">
                      <div className="flex items-center space-x-2">
                        <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                          {item.symbol}
                        </span>
                        <span className="text-sm font-semibold text-foreground">{item.company}</span>
                      </div>
                    </td>

                    {/* Earnings Date */}
                    <td className="p-3">
                      <div className="flex items-center space-x-1.5">
                        <Calendar className="w-3 h-3 text-muted-foreground" />
                        <span className="font-mono font-medium text-foreground">{item.earningsDate || '—'}</span>
                        {daysUntil !== null && daysUntil > 0 && (
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/10 text-amber-500">
                            <Clock className="w-2.5 h-2.5 mr-0.5" />
                            {daysUntil}天后
                          </span>
                        )}
                      </div>
                    </td>

                    {/* EPS Estimate */}
                    <td className="p-3 text-right">
                      <span className="font-numeric font-bold text-muted-foreground">
                        {formatEpsValue(item.epsEstimate)}
                      </span>
                    </td>

                    {/* EPS Actual */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        {epsBeat !== null && (
                          epsBeat
                            ? <TrendingUp className="w-3 h-3 text-stock-up" />
                            : <TrendingDown className="w-3 h-3 text-stock-down" />
                        )}
                        <span className={`font-numeric font-bold ${
                          epsBeat === true ? 'text-stock-up' : epsBeat === false ? 'text-stock-down' : 'text-foreground'
                        }`}>
                          {formatEpsValue(item.epsActual)}
                        </span>
                      </div>
                    </td>

                    {/* Revenue Estimate */}
                    <td className="p-3 text-right">
                      <span className="font-numeric font-bold text-muted-foreground">
                        {formatRevenueValue(item.revenueEstimate)}
                      </span>
                    </td>

                    {/* Revenue Actual */}
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end space-x-1">
                        {revBeat !== null && (
                          revBeat
                            ? <TrendingUp className="w-3 h-3 text-stock-up" />
                            : <TrendingDown className="w-3 h-3 text-stock-down" />
                        )}
                        <span className={`font-numeric font-bold ${
                          revBeat === true ? 'text-stock-up' : revBeat === false ? 'text-stock-down' : 'text-foreground'
                        }`}>
                          {formatRevenueValue(item.revenueActual)}
                        </span>
                      </div>
                    </td>

                    {/* Status */}
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold border ${statusCfg.className}`}>
                        <span className="mr-1">{statusCfg.icon}</span>
                        {statusCfg.label}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
