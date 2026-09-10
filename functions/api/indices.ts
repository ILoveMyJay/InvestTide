// functions/api/indices.ts
// 全球核心 8 大指数行情多源高可用 Edge API (EastMoney -> Sina 单次批量聚合 -> 终极优雅降级)

interface IndexConfigItem {
  code: string;
  name: string;
  sinaKey: string;
  secid: string;
  yahoo: string;
}

const INDEX_CONFIG: IndexConfigItem[] = [
  { code: '000001', name: '上证指数', sinaKey: 's_sh000001',  secid: '1.000001', yahoo: '000001.SS' },
  { code: '399001', name: '深证成指', sinaKey: 's_sz399001',  secid: '0.399001', yahoo: '399001.SZ' },
  { code: '399006', name: '创业板指', sinaKey: 's_sz399006',  secid: '0.399006', yahoo: '399006.SZ' },
  { code: '000688', name: '科创50',   sinaKey: 's_sh000688',  secid: '1.000688', yahoo: '000688.SS' },
  { code: 'N225',   name: '日经225',  sinaKey: 'int_nikkei',   secid: '100.N225', yahoo: '^N225' },
  { code: 'KS11',   name: '韩国KOSPI',sinaKey: 'int_kospi',    secid: '100.KS11', yahoo: '^KS11' },
  { code: 'HSI',    name: '恒生指数',  sinaKey: 'int_hangseng', secid: '100.HSI',  yahoo: '^HSI' },
  { code: 'NDX',    name: '纳斯达克',  sinaKey: 'int_nasdaq',   secid: '100.NDX',  yahoo: '^NDX' },
];

export const onRequestGet: PagesFunction = async () => {
  const secids = '1.000001,0.399001,0.399006,1.000688,100.N225,100.KS11,100.HSI,100.NDX';
  const fields = 'f2,f3,f4,f5,f6,f12,f14,f104,f105,f106';
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';
  const targetUrl = `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;

  // 1. 优先尝试主数据源：东方财富 Push API
  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (res.ok) {
      const data = await res.json() as any;
      if (data?.data?.diff && Array.isArray(data.data.diff) && data.data.diff.length > 0) {
        return Response.json(data, {
          headers: {
            'Cache-Control': 'max-age=5',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }
    }
  } catch (err: any) {
    console.warn('[Indices Edge] EastMoney fetch failed:', err.message);
  }

  // 2. 次级高可用数据源：新浪单次单请求批量行情聚合 (免限流, 50ms极速)
  try {
    const sinaKeys = INDEX_CONFIG.map(i => i.sinaKey).join(',');
    const sinaRes = await fetch(`https://hq.sinajs.cn/list=${sinaKeys}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        'Referer': 'https://finance.sina.com.cn/',
      },
    });

    if (sinaRes.ok) {
      const buf = await sinaRes.arrayBuffer();
      const text = new TextDecoder('gbk').decode(buf);
      const lines = text.split('\n').filter(Boolean);
      const dataMap = new Map<string, any>();

      for (const line of lines) {
        const match = line.match(/var hq_str_([a-zA-Z0-9_]+)="([^"]+)";/);
        if (match) {
          const key = match[1];
          const parts = match[2].split(',');
          if (parts.length >= 4) {
            // A股格式: 上证指数,当前价,涨跌额,涨跌幅,成交量,成交额
            // 国际格式: 日经指数,当前价,涨跌额,涨跌幅
            dataMap.set(key, {
              name: parts[0],
              price: parseFloat(parts[1]) || 0,
              changeAmount: parseFloat(parts[2]) || 0,
              changePct: parseFloat(parts[3]) || 0,
              volume: parseFloat(parts[4]) || 0,
              amount: parseFloat(parts[5]) || 0,
            });
          }
        }
      }

      if (dataMap.size > 0) {
        const diffList = INDEX_CONFIG.map(item => {
          const d = dataMap.get(item.sinaKey);
          return {
            f2: d ? d.price : 0,
            f3: d ? d.changePct : 0,
            f4: d ? d.changeAmount : 0,
            f5: d ? d.volume : 0,
            f6: d ? d.amount : 0,
            f12: item.code,
            f14: item.name,
            f104: 0,
            f105: 0,
            f106: 0,
          };
        });

        return Response.json({
          rc: 0,
          source: 'sina_fallback',
          data: { total: diffList.length, diff: diffList },
        }, {
          headers: {
            'Cache-Control': 'max-age=5',
            'Access-Control-Allow-Origin': '*',
          },
        });
      }
    }
  } catch (sinaErr: any) {
    console.warn('[Indices Edge] Sina Fallback failed:', sinaErr.message);
  }

  // 3. 终极保底结构 (确保无论如何返回 HTTP 200，绝不 500/502)
  const fallbackDiff = INDEX_CONFIG.map(item => ({
    f2: 0,
    f3: 0,
    f4: 0,
    f5: 0,
    f6: 0,
    f12: item.code,
    f14: item.name,
    f104: 0,
    f105: 0,
    f106: 0,
  }));

  return Response.json({
    rc: 0,
    source: 'empty_fallback',
    data: { total: fallbackDiff.length, diff: fallbackDiff },
  }, {
    headers: {
      'Cache-Control': 'max-age=5',
      'Access-Control-Allow-Origin': '*',
    },
  });
};
