interface Env {
  DB?: any;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { DB } = context.env;
  const method = context.request.method;
  const userId = context.data?.userId || 1;

  // 如果没有真实 D1 绑定，尝试优雅降级（本地无 D1 时）
  if (!DB) {
    if (method === 'GET') {
      return Response.json({
        success: true,
        source: 'memory_fallback',
        items: [
          { symbol: '600519', name: '贵州茅台', secid: '1.600519', group_name: '重点' },
          { symbol: '000001', name: '平安银行', secid: '0.000001', group_name: '全部' },
          { symbol: '300750', name: '宁德时代', secid: '0.300750', group_name: '观察' },
        ],
      });
    }
    return Response.json({ success: true, message: 'D1 not bound, operated in fallback' });
  }

  try {
    if (method === 'GET') {
      const { results } = await DB.prepare(
        'SELECT symbol, name, secid, group_name, added_at, sort_order FROM watchlist WHERE user_id = ? ORDER BY sort_order ASC, id DESC'
      ).bind(userId).all();
      return Response.json({ success: true, items: results || [] });
    }

    if (method === 'POST') {
      const body: any = await context.request.json();
      const { symbol, name, secid, group_name = '全部' } = body || {};
      if (!symbol || !secid) {
        return Response.json({ error: 'Missing symbol or secid' }, { status: 400 });
      }

      await DB.prepare(
        'INSERT OR REPLACE INTO watchlist (user_id, symbol, name, secid, group_name, added_at) VALUES (?, ?, ?, ?, ?, datetime("now"))'
      ).bind(userId, symbol, name || symbol, secid, group_name).run();

      return Response.json({ success: true, message: 'Added' }, { status: 201 });
    }

    if (method === 'DELETE') {
      const url = new URL(context.request.url);
      const symbol = url.searchParams.get('symbol');
      if (!symbol) {
        return Response.json({ error: 'Missing symbol parameter' }, { status: 400 });
      }

      await DB.prepare(
        'DELETE FROM watchlist WHERE user_id = ? AND symbol = ?'
      ).bind(userId, symbol).run();

      return Response.json({ success: true, message: 'Deleted' });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Database operation failed' }, { status: 500 });
  }
};
