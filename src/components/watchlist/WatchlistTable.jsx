import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { formatPrice, formatChange, formatAmount } from '../../utils/format';
import { MiniSparkline } from '../charts/MiniSparkline';
import { parseTicker } from '../../utils/ticker';

export function WatchlistTable({ items = [], quotes = {}, onDelete }) {
  const navigate = useNavigate();

  if (!items || items.length === 0) {
    return (
      <div className="p-12 text-center bg-card border border-border rounded-xl space-y-3">
        <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center mx-auto text-muted-foreground text-xl">
          ⭐
        </div>
        <h4 className="font-semibold text-foreground">自选股列表为空</h4>
        <p className="text-xs text-muted-foreground">点击右上角“添加自选”按钮，搜索并关注关注的股票吧！</p>
      </div>
    );
  }

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-border bg-secondary/30 text-[11px] text-muted-foreground font-semibold uppercase tracking-wider">
            <th className="py-3 px-4">股票名称 / 代码</th>
            <th className="py-3 px-4">现价</th>
            <th className="py-3 px-4">涨跌幅</th>
            <th className="py-3 px-4 hidden md:table-cell">20日趋势</th>
            <th className="py-3 px-4 hidden lg:table-cell">成交量</th>
            <th className="py-3 px-4 hidden lg:table-cell">市盈率 (PE)</th>
            <th className="py-3 px-4 text-right">操作</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border/60 text-xs">
          {items.map((item) => {
            const norm = parseTicker(item.symbol || item.code || '');
            const q = quotes[item.symbol]
              || quotes[item.secid]
              || quotes[norm.symbol]
              || quotes[norm.prefixedSymbol]
              || quotes[norm.eastmoneySecId]
              || {};

            const rawPrice = q.price ?? q.f2;
            const hasPrice = rawPrice !== undefined && rawPrice !== null && rawPrice > 0;
            const price = hasPrice ? rawPrice : null;

            const changePct = q.changePct ?? q.f3 ?? 0;
            const rawVolume = q.volume ?? q.f5;
            const volume = (rawVolume !== undefined && rawVolume !== null && rawVolume > 0) ? rawVolume : null;
            const rawPe = q.pe ?? q.f9;
            const pe = (rawPe !== undefined && rawPe !== null && rawPe > 0) ? rawPe : null;
            const isUp = changePct >= 0;

            return (
              <tr
                key={item.symbol}
                onClick={() => navigate(`/stock/${item.symbol}`)}
                className="hover:bg-secondary/50 cursor-pointer transition-colors"
              >
                <td className="py-3.5 px-4">
                  <div className="flex items-center space-x-2">
                    <span className="font-bold text-foreground">{item.name || item.symbol}</span>
                    <span className="font-numeric text-muted-foreground">{item.symbol}</span>
                    {item.group_name && (
                      <span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary text-[10px] font-medium">
                        {item.group_name}
                      </span>
                    )}
                  </div>
                </td>
                <td className="py-3.5 px-4 font-bold font-numeric text-foreground">
                  {hasPrice ? formatPrice(price) : '—'}
                </td>
                <td className="py-3.5 px-4">
                  {hasPrice ? (
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded font-numeric font-bold text-xs ${
                        isUp
                          ? 'bg-stock-up/10 text-stock-up'
                          : 'bg-stock-down/10 text-stock-down'
                      }`}
                    >
                      {isUp ? <ArrowUpRight className="w-3 h-3 mr-0.5" /> : <ArrowDownRight className="w-3 h-3 mr-0.5" />}
                      {formatChange(changePct)}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">—</span>
                  )}
                </td>
                <td className="py-3.5 px-4 hidden md:table-cell w-36">
                  <MiniSparkline isUp={isUp} height={28} />
                </td>
                <td className="py-3.5 px-4 font-numeric text-muted-foreground hidden lg:table-cell">
                  {volume !== null ? formatAmount(volume) : '—'}
                </td>
                <td className="py-3.5 px-4 font-numeric text-muted-foreground hidden lg:table-cell">
                  {pe !== null ? formatPrice(pe) : '—'}
                </td>
                <td className="py-3.5 px-4 text-right" onClick={(e) => e.stopPropagation()}>
                  <button
                    onClick={() => onDelete(item.symbol)}
                    className="p-1.5 rounded-lg text-muted-foreground hover:text-stock-up hover:bg-stock-up/10 transition-colors"
                    title="移除自选"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
