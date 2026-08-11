import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Clock, Wifi } from 'lucide-react';
import { formatTime } from '../../utils/format';

export function TopBar({ lastUpdated }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [isOpen, setIsOpen] = useState(false);
  const navigate = useNavigate();
  const searchRef = useRef(null);

  // 点击外部关闭搜索下拉列表
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // 联想搜索防抖与请求取消
  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      setIsOpen(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const json = await res.json();
          const list = json?.QuotationCodeTable?.Data || [];
          setResults(list.slice(0, 6)); // 取前 6 条
          setIsOpen(true);
        }
      } catch (e) {
        if (e.name !== 'AbortError') {
          console.warn('Search failed:', e);
        }
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSelect = (code) => {
    setQuery('');
    setIsOpen(false);
    navigate(`/stock/${code}`);
  };

  return (
    <header className="h-16 pl-64 pr-6 bg-card/80 backdrop-blur-md border-b border-border fixed top-0 right-0 left-0 z-20 flex items-center justify-between">
      {/* 股票搜索框 (圆角胶囊) */}
      <div className="relative w-80" ref={searchRef}>
        <div className="relative flex items-center">
          <Search className="w-4 h-4 absolute left-3.5 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder="搜索股票代码 / 名称 (如 600519)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => query && setIsOpen(true)}
            className="w-full pl-10 pr-4 py-1.5 rounded-full bg-secondary/60 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/50 transition-all"
          />
        </div>

        {/* 联想搜索结果下拉框 */}
        {isOpen && results.length > 0 && (
          <div className="absolute top-10 left-0 right-0 bg-card border border-border rounded-xl shadow-xl overflow-hidden z-50">
            {results.map((item, index) => (
              <button
                key={index}
                onClick={() => handleSelect(item.Code)}
                className="w-full px-4 py-2.5 flex items-center justify-between text-xs text-left hover:bg-secondary/70 transition-colors border-b border-border/40 last:border-0"
              >
                <div>
                  <span className="font-semibold text-foreground mr-2">{item.Name}</span>
                  <span className="text-muted-foreground font-numeric">{item.Code}</span>
                </div>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">
                  {item.SecurityTypeName || '股票'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 实时状态栏与呼吸灯 */}
      <div className="flex items-center space-x-6 text-xs">
        <div className="flex items-center space-x-2 bg-secondary/50 px-3 py-1.5 rounded-full border border-border/40">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-stock-down opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2 w-2 bg-stock-down"></span>
          </span>
          <span className="font-medium text-foreground">实时行情</span>
          <span className="text-muted-foreground">·</span>
          <span className="text-muted-foreground font-numeric">
            更新于 {formatTime(lastUpdated)}
          </span>
        </div>

        <div className="flex items-center text-muted-foreground text-[11px]" title="数据延迟正常范围: ≤ 5s">
          <Clock className="w-3.5 h-3.5 mr-1" />
          延迟 5s
        </div>
      </div>
    </header>
  );
}
