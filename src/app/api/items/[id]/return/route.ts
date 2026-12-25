import { ok, unauthorized, withApi } from '@/lib/http';
import { readSessionFromRequest } from '@/lib/session';
import { markReturned } from '@/lib/repo/claims';
import { DomainError } from '@/lib/errors';
import { getItemById } from '@/lib/repo/items';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export const POST = withApi<Ctx>('items.return', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();
  const { id } = await ctx.params;
  const itemId = Number(id);

  try {
    await markReturned(itemId, session.uid);
    const item = await getItemById(itemId);
    return ok({ item });
  } catch (err) {
    if (err instanceof DomainError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: err.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }
    throw err;
  }
});
