import React from 'react';
import { ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { formatPrice, formatChange } from '../../utils/format';
import { MiniSparkline } from '../charts/MiniSparkline';

export function IndexCard({ indexData, isSelected, onClick }) {
  const { name, price, changePct, changeAmount } = indexData || {};
  const isUp = changePct >= 0;

  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-xl cursor-pointer transition-all duration-200 border select-none ${
        isSelected
          ? 'bg-card border-primary shadow-lg shadow-primary/10 ring-1 ring-primary'
          : 'bg-card border-border hover:border-primary/50 hover:shadow-md'
      }`}
    >
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs font-semibold text-muted-foreground">{name}</span>
        <span
          className={`flex items-center text-xs font-bold font-numeric ${
            isUp ? 'text-stock-up' : 'text-stock-down'
          }`}
        >
          {isUp ? <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" /> : <ArrowDownRight className="w-3.5 h-3.5 mr-0.5" />}
          {formatChange(changePct)}
        </span>
      </div>

      <div className="flex items-baseline justify-between mb-2">
        <span className="text-xl font-bold font-numeric text-foreground tracking-tight">
          {formatPrice(price)}
        </span>
        <span className={`text-[11px] font-numeric font-medium ${isUp ? 'text-stock-up' : 'text-stock-down'}`}>
          {isUp ? '+' : ''}{formatPrice(changeAmount)}
        </span>
      </div>

      {/* 20日迷你走势 */}
      <MiniSparkline isUp={isUp} height={32} />
    </div>
  );
}
