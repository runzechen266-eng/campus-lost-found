import { badRequest, created, forbidden, notFound, ok, readJson, unauthorized, withApi } from '@/lib/http';
import { readSessionFromRequest } from '@/lib/session';
import { validateClaim } from '@/lib/validation';
import { createClaim, listClaimsByItem } from '@/lib/repo/claims';
import { DomainError } from '@/lib/errors';
import { getItemById } from '@/lib/repo/items';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function resolveId(ctx: Ctx): Promise<number> {
  const { id } = await ctx.params;
  const num = Number(id);
  return Number.isInteger(num) && num > 0 ? num : -1;
}

/** 发布者查看该信息下的所有认领申请（含他人认领，属于发布者可见的业务数据） */
export const GET = withApi<Ctx>('claims.list', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const itemId = await resolveId(ctx);
  const item = await getItemById(itemId);
  if (!item) return notFound('该信息不存在或已被删除');
  if (item.ownerId !== session.uid) return forbidden('只有发布者可以查看认领申请');

  const claims = await listClaimsByItem(itemId);
  return ok({ claims });
});

export const POST = withApi<Ctx>('claims.create', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const itemId = await resolveId(ctx);
  const body = await readJson(req);
  const parsed = validateClaim(body);
  if (!parsed.ok) return badRequest(parsed.errors);

  try {
    const claim = await createClaim(itemId, session.uid, parsed.value.message);
    return created({ claim });
  } catch (err) {
    if (err instanceof DomainError) {
      return new Response(JSON.stringify({ error: err.message, fields: err.fields }), {
        status: err.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }
    throw err;
  }
});
