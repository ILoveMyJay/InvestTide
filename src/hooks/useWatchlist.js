import { useState, useEffect } from 'react';
import { getSecId } from '../utils/constants';

const DEFAULT_WATCHLIST = [
  { symbol: '600519', name: '贵州茅台', secid: '1.600519', group_name: '重点' },
  { symbol: '000001', name: '平安银行', secid: '0.000001', group_name: '全部' },
  { symbol: '300750', name: '宁德时代', secid: '0.300750', group_name: '观察' },
  { symbol: '688981', name: '中芯国际', secid: '1.688981', group_name: '重点' },
  { symbol: '002594', name: '比亚迪',   secid: '0.002594', group_name: '观察' },
];

export function useWatchlist() {
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem('investtide_watchlist') || localStorage.getItem('tidesight_watchlist') || localStorage.getItem('stockscope_watchlist');
      return saved ? JSON.parse(saved) : DEFAULT_WATCHLIST;
    } catch {
      return DEFAULT_WATCHLIST;
    }
  });
  const [loading, setLoading] = useState(false);

  // 初始化拉取 D1
  const fetchWatchlist = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/watchlist');
      if (res.ok) {
        const json = await res.json();
        if (json.items && Array.isArray(json.items) && json.items.length > 0) {
          setItems(json.items);
          localStorage.setItem('investtide_watchlist', JSON.stringify(json.items));
        }
      }
    } catch (e) {
      console.warn('Watchlist D1 sync skipped:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWatchlist();
  }, []);

  const addStock = async (stock) => {
    const secid = stock.secid || getSecId(stock.symbol || stock.code);
    const newItem = {
      symbol: stock.symbol || stock.code,
      name: stock.name || stock.symbol || stock.code,
      secid,
      group_name: stock.group_name || '全部',
    };

    const next = [newItem, ...items.filter(i => i.symbol !== newItem.symbol)];
    setItems(next);
    localStorage.setItem('investtide_watchlist', JSON.stringify(next));

    try {
      await fetch('/api/watchlist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newItem),
      });
    } catch (e) {
      console.warn('Failed to sync add stock to D1:', e);
    }
  };

  const removeStock = async (symbol) => {
    const next = items.filter(i => i.symbol !== symbol);
    setItems(next);
    localStorage.setItem('investtide_watchlist', JSON.stringify(next));

    try {
      await fetch(`/api/watchlist?symbol=${symbol}`, { method: 'DELETE' });
    } catch (e) {
      console.warn('Failed to sync delete stock from D1:', e);
    }
  };

  return { items, loading, addStock, removeStock, refresh: fetchWatchlist };
}
