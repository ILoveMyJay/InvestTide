import React, { useState } from 'react';
import { Search, X, Plus } from 'lucide-react';

export function AddStockModal({ isOpen, onClose, onAdd }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [group, setGroup] = useState('全部');

  if (!isOpen) return null;

  const handleSearch = async (val) => {
    setQuery(val);
    if (!val.trim()) {
      setResults([]);
      return;
    }
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(val)}`);
      if (res.ok) {
        const json = await res.json();
        setResults((json?.QuotationCodeTable?.Data || []).slice(0, 5));
      }
    } catch (e) {
      console.warn('Modal search error:', e);
    }
  };

  const handleSelect = (item) => {
    onAdd({
      symbol: item.Code,
      name: item.Name,
      secid: item.QuoteID || (item.Code.startsWith('6') ? `1.${item.Code}` : `0.${item.Code}`),
      group_name: group,
    });
    setQuery('');
    setResults([]);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl animate-in fade-in zoom-in duration-200">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-lg text-foreground">添加自选股</h3>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 分组选择 */}
        <div className="flex items-center space-x-2 text-xs">
          <span className="text-muted-foreground">添加到分组:</span>
          {['全部', '重点', '观察'].map(g => (
            <button
              key={g}
              onClick={() => setGroup(g)}
              className={`px-3 py-1 rounded-full border text-xs font-medium transition-all ${
                group === g
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-secondary text-muted-foreground border-border'
              }`}
            >
              {g}
            </button>
          ))}
        </div>

        {/* 搜索框 */}
        <div className="relative">
          <Search className="w-4 h-4 absolute left-3.5 top-3 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="输入代码或名称 (如 600519)..."
            value={query}
            onChange={(e) => handleSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-secondary text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
            autoFocus
          />
        </div>

        {/* 搜索结果 */}
        <div className="divide-y divide-border/60 max-h-60 overflow-y-auto">
          {results.map((item, idx) => (
            <div
              key={idx}
              className="flex items-center justify-between py-2.5 px-2 hover:bg-secondary/60 rounded-lg transition-colors"
            >
              <div>
                <span className="font-bold text-xs text-foreground mr-2">{item.Name}</span>
                <span className="font-numeric text-xs text-muted-foreground">{item.Code}</span>
              </div>
              <button
                onClick={() => handleSelect(item)}
                className="flex items-center px-3 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:opacity-90"
              >
                <Plus className="w-3.5 h-3.5 mr-1" />
                添加
              </button>
            </div>
          ))}
          {query && results.length === 0 && (
            <p className="text-center text-xs text-muted-foreground py-6">未找到相关股票</p>
          )}
        </div>
      </div>
    </div>
  );
}
