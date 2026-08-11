// 计算 简单移动平均 MA
export function calcMA(data, period) {
  const result = [];
  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      result.push(null);
    } else {
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += data[i - j].close;
      }
      result.push(Number((sum / period).toFixed(2)));
    }
  }
  return result;
}

// 计算 指数移动平均 EMA
export function calcEMA(values, period) {
  const result = [];
  const k = 2 / (period + 1);
  let ema = values[0];

  for (let i = 0; i < values.length; i++) {
    if (i === 0) {
      result.push(values[0]);
    } else {
      ema = values[i] * k + ema * (1 - k);
      result.push(ema);
    }
  }
  return result;
}

// 计算 MACD (DIF, DEA, MACD柱)
export function calcMACD(data, shortP = 12, longP = 26, signalP = 9) {
  const closes = data.map(d => d.close);
  if (closes.length === 0) return { dif: [], dea: [], macd: [] };

  const emaShort = calcEMA(closes, shortP);
  const emaLong = calcEMA(closes, longP);

  const dif = emaShort.map((val, i) => val - emaLong[i]);
  const dea = calcEMA(dif, signalP);
  const macd = dif.map((val, i) => (val - dea[i]) * 2);

  return { dif, dea, macd };
}

// 计算 BOLL (上轨, 中轨, 下轨)
export function calcBOLL(data, period = 20, multiplier = 2) {
  const upper = [];
  const middle = [];
  const lower = [];

  for (let i = 0; i < data.length; i++) {
    if (i < period - 1) {
      upper.push(null);
      middle.push(null);
      lower.push(null);
    } else {
      let sum = 0;
      for (let j = 0; j < period; j++) {
        sum += data[i - j].close;
      }
      const ma = sum / period;

      let stdSum = 0;
      for (let j = 0; j < period; j++) {
        stdSum += Math.pow(data[i - j].close - ma, 2);
      }
      const std = Math.sqrt(stdSum / period);

      middle.push(Number(ma.toFixed(2)));
      upper.push(Number((ma + multiplier * std).toFixed(2)));
      lower.push(Number((ma - multiplier * std).toFixed(2)));
    }
  }

  return { upper, middle, lower };
}

// 计算 KDJ (N=9, M1=3, M2=3)
export function calcKDJ(data, n = 9) {
  const kArr = [];
  const dArr = [];
  const jArr = [];

  let lastK = 50;
  let lastD = 50;

  for (let i = 0; i < data.length; i++) {
    if (i < n - 1) {
      kArr.push(50);
      dArr.push(50);
      jArr.push(50);
    } else {
      let minLow = Infinity;
      let maxHigh = -Infinity;
      for (let j = 0; j < n; j++) {
        minLow = Math.min(minLow, data[i - j].low);
        maxHigh = Math.max(maxHigh, data[i - j].high);
      }

      const rsv = maxHigh === minLow ? 50 : ((data[i].close - minLow) / (maxHigh - minLow)) * 100;
      const k = (2 / 3) * lastK + (1 / 3) * rsv;
      const d = (2 / 3) * lastD + (1 / 3) * k;
      const j = 3 * k - 2 * d;

      kArr.push(Number(k.toFixed(2)));
      dArr.push(Number(d.toFixed(2)));
      jArr.push(Number(j.toFixed(2)));

      lastK = k;
      lastD = d;
    }
  }

  return { k: kArr, d: dArr, j: jArr };
}
