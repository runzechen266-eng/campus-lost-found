import { ok, withApi } from '@/lib/http';
import { buildLogoutCookie } from '@/lib/session';

export const dynamic = 'force-dynamic';

export const POST = withApi('auth.logout', async () =>
  ok({ ok: true }, { 'set-cookie': buildLogoutCookie() }),
);
