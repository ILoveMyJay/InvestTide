import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Flame, RefreshCw, ArrowUpRight, ArrowDownRight, ArrowUpDown, 
  Search 
} from 'lucide-react';
import { fetchDashboardData } from '../../services/api';
import { formatPrice, formatChange, formatAmount } from '../../utils/format';

const RATING_STYLES = {
  '高度控盘': 'bg-rose-500/15 text-rose-400 border-rose-500/30',
  '主力建仓': 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  '震荡洗盘': 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  '主力出货': 'bg-blue-500/15 text-blue-400 border-blue-500/30',
  '中性': 'bg-secondary text-muted-foreground border-border/60',
};

export function MainFundLeaderboard() {
  const navigate = useNavigate();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState('mainNetInflow');
  const [sortAsc, setSortAsc] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDashboardData('dde_top', { limit: 20 });
      if (res && res.success && res.data && Array.isArray(res.data.topBuying)) {
        setList(res.data.topBuying);
      } else if (res && Array.isArray(res.topBuying)) {
        setList(res.topBuying);
      } else if (res && res.data && Array.isArray(res.data)) {
        setList(res.data);
      } else {
        setList([]);
      }
    } catch (err) {
      console.error('Failed to load dde_top data:', err);
      setError('获取主力爆买榜单失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    const timer = setInterval(loadData, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredAndSortedList = useMemo(() => {
    let result = [...list];
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(item => 
        (item.name && item.name.toLowerCase().includes(q)) ||
        (item.code && item.code.toLowerCase().includes(q)) ||
        (item.symbol && item.symbol.toLowerCase().includes(q))
      );
    }
    result.sort((a, b) => {
      let valA = a[sortField] ?? 0;
      let valB = b[sortField] ?? 0;
      if (typeof valA === 'string') valA = valA.localeCompare(valB);
      return sortAsc ? (valA > valB ? 1 : -1) : (valA < valB ? 1 : -1);
    });
    return result;
  }, [list, searchQuery, sortField, sortAsc]);

  return (
    <div className="rounded-2xl bg-card border border-border p-6 shadow-sm space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-border/50 pb-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-stock-up/15 flex items-center justify-center text-stock-up">
            <Flame className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-lg font-bold text-foreground">主力爆买 Top20 榜单</h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-stock-up/15 text-stock-up border border-stock-up/30">
                DDE 大单净量实时追踪
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              全市场超大单及大单资金加速流入、控盘评级最高的标的排名
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* Search Box */}
          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="搜索代码 / 名称..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 pr-3 py-1.5 rounded-xl bg-secondary border border-border text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:border-primary w-40"
            />
          </div>
          {/* Refresh Button */}
          <button
            onClick={loadData}
            disabled={loading}
            className="flex items-center px-3 py-1.5 rounded-xl bg-secondary border border-border hover:bg-secondary/80 text-xs font-medium text-muted-foreground transition-all"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin text-primary' : ''}`} />
            刷新
          </button>
        </div>
      </div>

      {/* Table Content */}
      {loading && list.length === 0 ? (
        <div className="flex items-center justify-center py-12">
          <div className="flex flex-col items-center space-y-2">
            <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-xs text-muted-foreground">正在拉取全市场主力爆买 Top20 榜单...</p>
          </div>
        </div>
      ) : error && list.length === 0 ? (
        <div className="text-center py-8 text-xs text-muted-foreground">{error}</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border text-muted-foreground font-semibold bg-secondary/30">
                <th className="p-3 w-14 text-center">排名</th>
                <th className="p-3">代码</th>
                <th className="p-3">名称</th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground select-none" onClick={() => handleSort('price')}>
                  最新价 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground select-none" onClick={() => handleSort('changePercent')}>
                  涨跌幅 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground select-none" onClick={() => handleSort('mainNetInflow')}>
                  主力净买入 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground select-none" onClick={() => handleSort('mainRatio')}>
                  主力净占比 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-right cursor-pointer hover:text-foreground select-none" onClick={() => handleSort('ddx')}>
                  DDX 净量 <ArrowUpDown className="inline w-3 h-3 ml-0.5" />
                </th>
                <th className="p-3 text-center">控盘评级</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {filteredAndSortedList.map((item, idx) => {
                const rank = idx + 1;
                const code = item.code || item.symbol || '';
                const isUp = (item.changePercent || 0) >= 0;
                const rating = item.rating || item.controlRating || '高度控盘';
                const ratingBadge = RATING_STYLES[rating] || RATING_STYLES['中性'];

                return (
                  <tr
                    key={code || idx}
                    onClick={() => navigate(`/stock/${code}`)}
                    className="hover:bg-secondary/40 transition-colors cursor-pointer"
                  >
                    {/* Rank */}
                    <td className="p-3 text-center">
                      {rank === 1 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-500/20 text-amber-400 font-bold border border-amber-500/40 text-xs">
                          🥇
                        </span>
                      ) : rank === 2 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-slate-300/20 text-slate-300 font-bold border border-slate-300/40 text-xs">
                          🥈
                        </span>
                      ) : rank === 3 ? (
                        <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-amber-700/20 text-amber-600 font-bold border border-amber-700/40 text-xs">
                          🥉
                        </span>
                      ) : (
                        <span className="font-mono text-muted-foreground font-semibold">#{rank}</span>
                      )}
                    </td>

                    {/* Ticker */}
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-primary/10 text-primary border border-primary/20">
                        {code}
                      </span>
                    </td>

                    {/* Name */}
                    <td className="p-3">
                      <span className="font-semibold text-foreground hover:text-primary transition-colors">
                        {item.name || code}
                      </span>
                    </td>

                    {/* Price */}
                    <td className="p-3 text-right font-numeric font-bold text-foreground">
                      {formatPrice(item.price)}
                    </td>

                    {/* Change % */}
                    <td className="p-3 text-right">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded font-numeric font-bold ${
                        isUp ? 'bg-stock-up/10 text-stock-up' : 'bg-stock-down/10 text-stock-down'
                      }`}>
                        {isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                        {formatChange(item.changePercent)}
                      </span>
                    </td>

                    {/* Main Net Inflow */}
                    <td className="p-3 text-right font-numeric font-bold text-stock-up">
                      +{formatAmount(item.mainNetInflow)}
                    </td>

                    {/* Main Ratio */}
                    <td className="p-3 text-right font-numeric font-semibold text-foreground">
                      {item.mainRatio ? `${item.mainRatio.toFixed(2)}%` : '—'}
                    </td>

                    {/* DDX */}
                    <td className="p-3 text-right font-numeric font-bold text-stock-up">
                      {item.ddx ? `${item.ddx.toFixed(3)}%` : '—'}
                    </td>

                    {/* Rating Badge */}
                    <td className="p-3 text-center">
                      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${ratingBadge}`}>
                        {rating}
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
