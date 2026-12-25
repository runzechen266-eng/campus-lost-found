import { badRequest, conflict, forbidden, notFound, ok, readJson, unauthorized, withApi } from '@/lib/http';
import { readSessionFromRequest } from '@/lib/session';
import { validateItem } from '@/lib/validation';
import { deleteItem, getItemById, updateItem } from '@/lib/repo/items';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

async function resolveId(ctx: Ctx): Promise<number> {
  const { id } = await ctx.params;
  const num = Number(id);
  return Number.isInteger(num) && num > 0 ? num : -1;
}

export const GET = withApi<Ctx>('items.get', async (_req, ctx) => {
  const id = await resolveId(ctx);
  const item = await getItemById(id);
  if (!item) return notFound('该信息不存在或已被删除');
  return ok({ item });
});

export const PATCH = withApi<Ctx>('items.update', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const id = await resolveId(ctx);
  const existing = await getItemById(id);
  if (!existing) return notFound('该信息不存在或已被删除');
  if (existing.ownerId !== session.uid) return forbidden('只能修改自己发布的信息');

  const body = await readJson(req);
  const parsed = validateItem(body);
  if (!parsed.ok) return badRequest(parsed.errors);

  const item = await updateItem(id, session.uid, parsed.value);
  if (!item) return forbidden('只能修改自己发布的信息');
  return ok({ item });
});

export const DELETE = withApi<Ctx>('items.delete', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const id = await resolveId(ctx);
  const existing = await getItemById(id);
  if (!existing) return notFound('该信息不存在或已被删除');
  if (existing.ownerId !== session.uid) return forbidden('只能删除自己发布的信息');
  if (existing.status === 'claimed' || existing.status === 'returned') {
    return conflict('已有认领流程在进行，请改为"确认归还"而不是删除');
  }

  const deleted = await deleteItem(id, session.uid);
  if (!deleted) return forbidden('只能删除自己发布的信息');
  return ok({ ok: true, id });
});
