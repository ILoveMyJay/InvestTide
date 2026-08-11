export const onRequestGet: PagesFunction = async () => {
  // m:90+t:2 行业板块, fid=f62 (主力净流入排序), po=1 (倒序)
  const targetUrl = 'https://push2.eastmoney.com/api/qt/clist/get?fs=m:90+t:2&fid=f62&po=1&pz=20&pn=1&np=1&fltt=2&invt=2&fields=f12,f14,f2,f3,f62';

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
        'Cache-Control': 'max-age=15',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Failed to fetch sector flows' }, { status: 500 });
  }
};
