// 格式化价格，保留两位小数
export function formatPrice(value, decimals = 2) {
  if (value === undefined || value === null || isNaN(value)) return '--';
  return Number(value).toFixed(decimals);
}

// 格式化涨跌幅 (带 +/- 符号)
export function formatChange(value) {
  if (value === undefined || value === null || isNaN(value)) return '--%';
  const num = Number(value);
  const sign = num > 0 ? '+' : '';
  return `${sign}${num.toFixed(2)}%`;
}

// 格式化金额/成交量 (如 12.3亿, 45.6万)
export function formatAmount(value) {
  if (value === undefined || value === null || isNaN(value)) return '--';
  const num = Math.abs(Number(value));
  const sign = Number(value) < 0 ? '-' : '';

  if (num >= 1e12) {
    return `${sign}${(num / 1e12).toFixed(2)}万亿`;
  }
  if (num >= 1e8) {
    return `${sign}${(num / 1e8).toFixed(2)}亿`;
  }
  if (num >= 1e4) {
    return `${sign}${(num / 1e4).toFixed(2)}万`;
  }
  return `${sign}${num.toFixed(0)}`;
}

// 格式化时间 HH:MM:SS
export function formatTime(date = new Date()) {
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return `${h}:${m}:${s}`;
}
