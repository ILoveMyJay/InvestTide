import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ArrowDownRight, Star } from 'lucide-react';
import { formatPrice, formatChange, formatAmount } from '../../utils/format';

export function StockHeader({ info = {}, quote = {}, isWatchlisted, onToggleWatchlist }) {
  const navigate = useNavigate();
  const price = quote.price || quote.f2 || 100;
  const changePct = quote.changePct || quote.f3 || 0;
  const marketCap = quote.marketCap || quote.f20 || 180000000000;
  const pe = quote.pe || quote.f9 || 22.5;
  const pb = quote.pb || quote.f23 || 3.2;
  const volume = quote.volume || quote.f5 || 250000;
  const isUp = changePct >= 0;

  const metrics = [
    { label: '现价', value: formatPrice(price), sub: formatChange(changePct), isUp },
    { label: '总市值', value: formatAmount(marketCap) },
    { label: '市盈率 (PE)', value: formatPrice(pe) },
    { label: '市净率 (PB)', value: formatPrice(pb) },
    { label: '今日成交量', value: formatAmount(volume) },
    { label: '景气度评分', value: '86 分', isAccent: true },
  ];

  return (
    <div className="space-y-6">
      {/* 页头基本信息 */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <button
            onClick={() => navigate(-1)}
            className="p-2 rounded-xl bg-card border border-border hover:bg-secondary transition-colors"
          >
            <ArrowLeft className="w-4 h-4 text-foreground" />
          </button>
          <div>
            <div className="flex items-center space-x-3">
              <h2 className="text-2xl font-bold tracking-tight text-foreground">{info.name || '贵州茅台'}</h2>
              <span className="font-numeric text-sm font-semibold text-muted-foreground px-2 py-0.5 rounded bg-secondary">
                {info.code || '600519'}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-primary/10 text-primary text-xs font-semibold">
                {info.industry || '白酒 / 消费'}
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={onToggleWatchlist}
          className={`flex items-center px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm ${
            isWatchlisted
              ? 'bg-amber-500/15 text-amber-500 border border-amber-500/30'
              : 'bg-primary text-primary-foreground hover:opacity-90'
          }`}
        >
          <Star className={`w-4 h-4 mr-1.5 ${isWatchlisted ? 'fill-amber-500' : ''}`} />
          {isWatchlisted ? '已加入自选' : '加自选'}
        </button>
      </div>

      {/* 6 个核心指标卡 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
        {metrics.map((m, idx) => (
          <div key={idx} className="bg-card border border-border rounded-xl p-3.5 space-y-1">
            <span className="text-xs text-muted-foreground font-medium block">{m.label}</span>
            <div className="flex items-baseline justify-between">
              <span className={`text-lg font-bold font-numeric ${m.isAccent ? 'text-primary' : 'text-foreground'}`}>
                {m.value}
              </span>
              {m.sub && (
                <span className={`text-xs font-numeric font-semibold flex items-center ${m.isUp ? 'text-stock-up' : 'text-stock-down'}`}>
                  {m.isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                  {m.sub}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
