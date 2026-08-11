import { SignJWT } from 'jose';

interface Env {
  JWT_SECRET?: string;
  DB?: any;
}

export const onRequestPost: PagesFunction<Env> = async (context) => {
  try {
    const body = await context.request.json() as { username?: string; password?: string };
    const { username, password } = body || {};

    if (username !== 'admin' || password !== 'admin123') {
      return Response.json({ success: false, error: '用户名或密码不正确' }, { status: 401 });
    }

    const secretKey = context.env.JWT_SECRET || 'stockscope-jwt-secret-key-2026';
    const secret = new TextEncoder().encode(secretKey);

    const token = await new SignJWT({ sub: 1, username: 'admin' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(secret);

    const headers = new Headers({
      'Content-Type': 'application/json',
      'Set-Cookie': `auth_token=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${7 * 24 * 3600}`,
    });

    return new Response(JSON.stringify({ success: true, username: 'admin', token }), {
      status: 200,
      headers,
    });
  } catch (err: any) {
    return Response.json({ success: false, error: err.message || '登录异常' }, { status: 500 });
  }
};
