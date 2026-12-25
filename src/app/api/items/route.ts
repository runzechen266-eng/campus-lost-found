import { badRequest, created, ok, readJson, unauthorized, withApi } from '@/lib/http';
import { readSessionFromRequest } from '@/lib/session';
import { validateItem } from '@/lib/validation';
import { createItem, listItems } from '@/lib/repo/items';

export const dynamic = 'force-dynamic';

export const GET = withApi('items.list', async (req: Request) => {
  const url = new URL(req.url);
  const result = await listItems({
    keyword: url.searchParams.get('keyword') || undefined,
    kind: url.searchParams.get('kind') || undefined,
    category: url.searchParams.get('category') || undefined,
    status: url.searchParams.get('status') || undefined,
    page: Number(url.searchParams.get('page') || 1),
    pageSize: Number(url.searchParams.get('pageSize') || 9),
  });
  return ok(result);
});

export const POST = withApi('items.create', async (req: Request) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const body = await readJson(req);
  const parsed = validateItem(body);
  if (!parsed.ok) return badRequest(parsed.errors);

  const item = await createItem(session.uid, parsed.value);
  return created({ item });
});
