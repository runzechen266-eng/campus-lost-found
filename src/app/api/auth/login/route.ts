import { badRequest, ok, readJson, tooMany, unauthorized, withApi } from '@/lib/http';
import { validateLogin } from '@/lib/validation';
import { verifyPassword } from '@/lib/password';
import { buildSessionCookie, createSessionToken } from '@/lib/session';
import { findUserByEmail } from '@/lib/repo/users';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export const POST = withApi('auth.login', async (req: Request) => {
  const limited = rateLimit(req, 'login', 10, 60_000);
  if (!limited.allowed) return tooMany('登录尝试过于频繁，请 1 分钟后再试');

  const body = await readJson(req);
  const parsed = validateLogin(body);
  if (!parsed.ok) return badRequest(parsed.errors);

  const user = await findUserByEmail(parsed.value.email);
  // 统一提示，避免暴露"该邮箱是否存在"
  if (!user || !(await verifyPassword(parsed.value.password, user.passwordHash))) {
    return unauthorized('邮箱或密码不正确');
  }

  const token = createSessionToken(user.id);
  return ok(
    { user: { id: user.id, email: user.email, nickname: user.nickname } },
    { 'set-cookie': buildSessionCookie(token) },
  );
});
