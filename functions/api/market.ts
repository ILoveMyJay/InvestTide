export const onRequestGet: PagesFunction = async () => {
  try {
    // 1. 获取全A股涨跌概况 (使用上证与深证的汇总字段 f104上涨, f105下跌, f106平盘)
    const marketUrl = 'https://push2.eastmoney.com/api/qt/ulist.np/get?secids=1.000001,0.399001&fields=f2,f3,f6,f104,f105,f106&fltt=2&invt=2';
    
    // 2. 尝试获取涨停板数据
    const ztUrl = 'https://push2ex.eastmoney.com/getTopicZTPool?ut=7eea3edcaed734bea9teleTrading&dpt=wz.ztzt&Pageindex=0&pagesize=100&sort=fbt%3Aasc';
    const dtUrl = 'https://push2ex.eastmoney.com/getTopicDTPool?ut=7eea3edcaed734bea9teleTrading&dpt=wz.ztzt&Pageindex=0&pagesize=100&sort=fund%3Adesc';

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Referer': 'https://quote.eastmoney.com/',
    };

    const [marketRes, ztRes, dtRes] = await Promise.allSettled([
      fetch(marketUrl, { headers }),
      fetch(ztUrl, { headers }),
      fetch(dtUrl, { headers }),
    ]);

    let marketData: any = null;
    let limitUpCount = 0;
    let limitDownCount = 0;

    if (marketRes.status === 'fulfilled' && marketRes.value.ok) {
      marketData = await marketRes.value.json();
    }

    if (ztRes.status === 'fulfilled' && ztRes.value.ok) {
      const ztJson: any = await ztRes.value.json();
      if (ztJson?.data?.pool) {
        limitUpCount = ztJson.data.pool.length || 0;
      }
    }

    if (dtRes.status === 'fulfilled' && dtRes.value.ok) {
      const dtJson: any = await dtRes.value.json();
      if (dtJson?.data?.pool) {
        limitDownCount = dtJson.data.pool.length || 0;
      }
    }

    return Response.json({
      success: true,
      raw: marketData,
      limitUpCount,
      limitDownCount,
    }, {
      headers: {
        'Cache-Control': 'max-age=10',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Failed to fetch market metrics' }, { status: 500 });
  }
};
