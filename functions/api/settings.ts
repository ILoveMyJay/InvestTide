interface Env {
  DB?: any;
}

export const onRequest: PagesFunction<Env> = async (context) => {
  const { DB } = context.env;
  const method = context.request.method;
  const userId = context.data?.userId || 1;

  if (!DB) {
    if (method === 'GET') {
      return Response.json({ theme: 'dark', autoRefresh: true });
    }
    return Response.json({ success: true });
  }

  try {
    if (method === 'GET') {
      const row = await DB.prepare(
        'SELECT settings_json FROM user_settings WHERE user_id = ?'
      ).bind(userId).first();
      return Response.json(row?.settings_json ? JSON.parse(row.settings_json as string) : { theme: 'dark' });
    }

    if (method === 'PUT' || method === 'POST') {
      const settings = await context.request.json();
      const settingsStr = JSON.stringify(settings || {});
      await DB.prepare(
        'INSERT INTO user_settings (user_id, settings_json, updated_at) VALUES (?, ?, datetime("now")) ON CONFLICT(user_id) DO UPDATE SET settings_json = ?, updated_at = datetime("now")'
      ).bind(userId, settingsStr, settingsStr).run();

      return Response.json({ success: true });
    }

    return Response.json({ error: 'Method not allowed' }, { status: 405 });
  } catch (err: any) {
    return Response.json({ error: err.message || 'Settings operation failed' }, { status: 500 });
  }
};
