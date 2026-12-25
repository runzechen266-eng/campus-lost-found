import { created, badRequest, conflict, readJson, tooMany, withApi } from '@/lib/http';
import { validateRegister } from '@/lib/validation';
import { hashPassword } from '@/lib/password';
import { buildSessionCookie, createSessionToken } from '@/lib/session';
import { createUser, DuplicateEmailError } from '@/lib/repo/users';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

export const POST = withApi('auth.register', async (req: Request) => {
  const limited = rateLimit(req, 'register', 10, 60_000);
  if (!limited.allowed) return tooMany();

  const body = await readJson(req);
  const parsed = validateRegister(body);
  if (!parsed.ok) return badRequest(parsed.errors);

  try {
    const user = await createUser({
      email: parsed.value.email,
      nickname: parsed.value.nickname,
      passwordHash: await hashPassword(parsed.value.password),
    });
    const token = createSessionToken(user.id);
    return created({ user }, { 'set-cookie': buildSessionCookie(token) });
  } catch (err) {
    if (err instanceof DuplicateEmailError) return conflict(err.message);
    throw err;
  }
});
