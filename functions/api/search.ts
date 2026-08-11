export const onRequestGet: PagesFunction = async ({ request }) => {
  const url = new URL(request.url);
  const q = url.searchParams.get('q') || '';
  if (!q) {
    return Response.json({ QuotationCodeTable: { Data: [] } });
  }

  const token = 'D43BF722C8E33BDC906FB84D85E326E8';
  const targetUrl = `https://searchapi.eastmoney.com/api/suggest/get?input=${encodeURIComponent(q)}&type=14&token=${token}`;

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
        'Cache-Control': 'max-age=60',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Failed to search stock' }, { status: 500 });
  }
};
