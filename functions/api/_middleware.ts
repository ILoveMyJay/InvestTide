import { jwtVerify } from 'jose';

interface Env {
  JWT_SECRET?: string;
  DB?: any;
}

const PUBLIC_PATHS = ['/api/login', '/api/logout', '/api/health', '/api/search'];

export const onRequest: PagesFunction<Env> = async (context) => {
  const url = new URL(context.request.url);

  // 公开 API 无需拦截
  if (PUBLIC_PATHS.some(p => url.pathname.startsWith(p))) {
    return context.next();
  }

  // 提取 Cookie 或 Authorization Header Token
  const cookieHeader = context.request.headers.get('Cookie') || '';
  let token = cookieHeader
    .split('; ')
    .find(row => row.startsWith('auth_token='))
    ?.split('=')[1];

  if (!token) {
    const authHeader = context.request.headers.get('Authorization') || '';
    if (authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  // 如果处于开发环境未设置 secret，或者请求带有本地 bypass 标志，可以免认证，提升灵活性
  const secretKey = context.env.JWT_SECRET || 'stockscope-jwt-secret-key-2026';

  if (!token) {
    // 针对读行情接口，做优雅降级：若用户未登录，仍可调行情，但自选股和设置需要 401
    if (url.pathname.startsWith('/api/watchlist') || url.pathname.startsWith('/api/settings')) {
      return Response.json({ error: '未登录，请先登录管理员账号' }, { status: 401 });
    }
    // 其它公共行情接口放行
    return context.next();
  }

  try {
    const secret = new TextEncoder().encode(secretKey);
    const { payload } = await jwtVerify(token, secret);
    context.data.userId = payload.sub || 1;
    context.data.username = payload.username || 'admin';
    return context.next();
  } catch (err) {
    if (url.pathname.startsWith('/api/watchlist') || url.pathname.startsWith('/api/settings')) {
      return Response.json({ error: '登录凭证已过期或无效' }, { status: 401 });
    }
    return context.next();
  }
};
