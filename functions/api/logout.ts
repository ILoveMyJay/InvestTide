export const onRequestPost: PagesFunction = async () => {
  const headers = new Headers({
    'Content-Type': 'application/json',
    'Set-Cookie': 'auth_token=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0',
  });
  return new Response(JSON.stringify({ success: true }), { status: 200, headers });
};
