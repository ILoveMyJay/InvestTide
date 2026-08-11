export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const secid = url.searchParams.get('secid') || '1.000001';
  const klt = url.searchParams.get('klt') || '101'; // 101日K, 102周K, 103月K
  const lmt = url.searchParams.get('lmt') || '300'; // 数据限制条数
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';

  const fields1 = 'f1,f2,f3,f4,f5,f6,f7,f8,f9,f10,f11,f12,f13';
  const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f58,f59,f60,f61';
  const targetUrl = `https://push2his.eastmoney.com/api/qt/stock/kline/get?secid=${secid}&klt=${klt}&fqt=1&beg=20200101&end=20500101&lmt=${lmt}&fields1=${fields1}&fields2=${fields2}&ut=${ut}`;

  try {
    const res = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        'Referer': 'https://quote.eastmoney.com/',
      },
    });

    if (!res.ok) {
      return Response.json({ error: `Upstream error: ${res.status}` }, { status: res.status });
    }

    const data = await res.json();
    return Response.json(data, {
      headers: {
        'Cache-Control': 'max-age=30',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Failed to fetch kline' }, { status: 500 });
  }
};
