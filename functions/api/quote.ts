export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const secids = url.searchParams.get('secids') || '1.600519,0.000001,0.300750';
  const fields = 'f2,f3,f4,f5,f6,f9,f12,f14,f15,f16,f17,f18,f20,f21,f23,f127';
  const ut = 'fa5fd1943c7b386f172d6893dbfba10b';
  const targetUrl = `https://push2.eastmoney.com/api/qt/ulist.np/get?secids=${secids}&fields=${fields}&fltt=2&invt=2&ut=${ut}`;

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
        'Cache-Control': 'max-age=5',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Failed to fetch quote' }, { status: 500 });
  }
};
