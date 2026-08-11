import React, { useState, useEffect } from 'react';
import { Plus, Download, Upload, RefreshCw } from 'lucide-react';
import { useWatchlist } from '../hooks/useWatchlist';
import { fetchWithRetry } from '../services/api';
import { WatchlistTable } from '../components/watchlist/WatchlistTable';
import { AddStockModal } from '../components/watchlist/AddStockModal';

import { parseTicker } from '../utils/ticker';

export function Watchlist() {
  const { items, addStock, removeStock, refresh } = useWatchlist();
  const [activeGroup, setActiveGroup] = useState('全部');
  const [sortKey, setSortKey] = useState('default'); // default, price, changePct, volume
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [quotes, setQuotes] = useState({});

  // 批量拉取自选股实时行情
  const loadQuotes = async () => {
    if (!items || items.length === 0) return;
    const secids = items
      .map(i => i.secid || parseTicker(i.symbol || i.code).eastmoneySecId)
      .filter(Boolean)
      .join(',');

    try {
      const json = await fetchWithRetry(`/api/quote?secids=${secids}`);
      const list = json?.data?.diff || [];
      const qMap = {};
      list.forEach(item => {
        const quoteObj = {
          price: item.f2,
          changePct: item.f3,
          volume: item.f5,
          pe: item.f9,
        };
        const code = item.f12;
        if (code) qMap[code] = quoteObj;
        if (item.secid) qMap[item.secid] = quoteObj;
        const norm = parseTicker(item.secid || code);
        if (norm.symbol) qMap[norm.symbol] = quoteObj;
        if (norm.prefixedSymbol) qMap[norm.prefixedSymbol] = quoteObj;
        if (norm.eastmoneySecId) qMap[norm.eastmoneySecId] = quoteObj;
      });
      setQuotes(qMap);
    } catch (e) {
      console.warn('Watchlist quotes failed:', e);
    }
  };

  useEffect(() => {
    loadQuotes();
    const timer = setInterval(loadQuotes, 15000);
    return () => clearInterval(timer);
  }, [items]);

  // 过滤分组
  const filteredItems = items.filter(item => {
    if (activeGroup === '全部') return true;
    return item.group_name === activeGroup;
  });

  // 排序
  const sortedItems = [...filteredItems].sort((a, b) => {
    const qA = quotes[a.symbol] || {};
    const qB = quotes[b.symbol] || {};
    if (sortKey === 'price') return (qB.price || 0) - (qA.price || 0);
    if (sortKey === 'changePct') return (qB.changePct || 0) - (qA.changePct || 0);
    if (sortKey === 'volume') return (qB.volume || 0) - (qA.volume || 0);
    return 0;
  });

  // 导出 JSON
  const handleExport = () => {
    const blob = new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stockscope-watchlist-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // 导入 JSON
  const handleImport = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(evt.target?.result);
        if (Array.isArray(parsed)) {
          parsed.forEach(item => addStock(item));
        }
      } catch (err) {
        alert('文件格式错误');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* 操作与分组头 */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        {/* 分组标签页 */}
        <div className="flex items-center space-x-1.5 bg-card p-1 rounded-xl border border-border">
          {['全部', '重点', '观察'].map(group => (
            <button
              key={group}
              onClick={() => setActiveGroup(group)}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                activeGroup === group
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {group}
            </button>
          ))}
        </div>

        {/* 排序与控制栏 */}
        <div className="flex items-center space-x-3">
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-card border border-border text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="default">默认排序</option>
            <option value="price">按现价排序</option>
            <option value="changePct">按涨跌幅排序</option>
            <option value="volume">按成交量排序</option>
          </select>

          <button
            onClick={() => setIsModalOpen(true)}
            className="flex items-center px-4 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-bold shadow-sm shadow-primary/20 hover:opacity-90 transition-opacity"
          >
            <Plus className="w-4 h-4 mr-1" />
            添加自选
          </button>
        </div>
      </div>

      {/* 自选股主表格 */}
      <WatchlistTable items={sortedItems} quotes={quotes} onDelete={removeStock} />

      {/* 底部操作与导出 */}
      <div className="flex items-center justify-between pt-2 border-t border-border/50 text-xs text-muted-foreground">
        <span>共关追踪 {sortedItems.length} 只个股</span>
        <div className="flex items-center space-x-3">
          <button onClick={handleExport} className="flex items-center hover:text-foreground">
            <Download className="w-3.5 h-3.5 mr-1" />
            导出 JSON
          </button>
          <label className="flex items-center hover:text-foreground cursor-pointer">
            <Upload className="w-3.5 h-3.5 mr-1" />
            导入 JSON
            <input type="file" accept=".json" onChange={handleImport} className="hidden" />
          </label>
        </div>
      </div>

      {/* 添加自选弹窗 */}
      <AddStockModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onAdd={addStock}
      />
    </div>
  );
}
