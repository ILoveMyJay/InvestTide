import { INDEX_MAP } from '../utils/constants';

// 解析指数大盘列表，按 f12 代码精确匹配
export function parseIndices(apiData) {
  const raw = apiData?.data?.diff;
  const list = Array.isArray(raw) ? raw : (raw ? Object.values(raw) : []);
  const resultMap = {};

  list.forEach((item) => {
    const code = item.f12;
    if (code && INDEX_MAP[code]) {
      resultMap[code] = {
        code,
        secid: INDEX_MAP[code].secid,
        name: item.f14 || INDEX_MAP[code].name,
        price: item.f2 !== undefined ? Number(item.f2) : 0,
        changePct: item.f3 !== undefined ? Number(item.f3) : 0,
        changeAmount: item.f4 !== undefined ? Number(item.f4) : 0,
        volume: item.f5 !== undefined ? Number(item.f5) : 0,
        amount: item.f6 !== undefined ? Number(item.f6) : 0,
        upCount: item.f104 || 0,
        downCount: item.f105 || 0,
        flatCount: item.f106 || 0,
      };
    }
  });

  return resultMap;
}

// 解析 KLine 逗号分割的字符串数组
export function parseKlines(apiData) {
  const rawKlines = apiData?.data?.klines || [];
  const parsed = [];

  rawKlines.forEach((line) => {
    // 格式: 日期,开盘,收盘,最高,最低,成交量,成交额,振幅,涨跌幅,涨跌额,换手率
    const parts = line.split(',');
    if (parts.length >= 7) {
      const open = Number(parts[1]);
      const close = Number(parts[2]);
      const high = Number(parts[3]);
      const low = Number(parts[4]);
      const volume = Number(parts[5]);
      const amount = Number(parts[6]);
      const changePct = Number(parts[8] || 0);

      parsed.push({
        timestamp: new Date(parts[0]).getTime(),
        date: parts[0],
        open,
        close,
        high,
        low,
        volume,
        amount,
        changePct,
      });
    }
  });

  return {
    code: apiData?.data?.code || '',
    name: apiData?.data?.name || '',
    data: parsed,
  };
}

// 解析资金流向数据
export function parseFundFlow(apiData) {
  const rawList = apiData?.data?.klines || [];
  return rawList.map((line) => {
    const parts = line.split(',');
    return {
      date: parts[0],
      mainInflow: Number(parts[1] || 0),   // 主力净流入
      superLarge: Number(parts[2] || 0),   // 超大单
      large: Number(parts[3] || 0),        // 大单
      medium: Number(parts[4] || 0),       // 中单
      small: Number(parts[5] || 0),        // 小单
    };
  });
}
