import { notFound, ok, withApi } from '@/lib/http';
import { getItemById, listMatchCandidates } from '@/lib/repo/items';
import { pickTopMatches } from '@/lib/matching';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/**
 * 亮点功能的接口：给一条信息找出最可能对应的"另一侧"记录
 * 丢失 → 在招领里找；招领 → 在寻物里找
 */
export const GET = withApi<Ctx>('items.match', async (_req, ctx) => {
  const { id } = await ctx.params;
  const itemId = Number(id);
  const item = await getItemById(itemId);
  if (!item) return notFound('该信息不存在或已被删除');

  const pool = await listMatchCandidates(item);
  const matches = pickTopMatches(
    {
      kind: item.kind,
      category: item.category,
      title: item.title,
      description: item.description,
      location: item.location,
      happenedAt: item.happenedAt,
    },
    pool.map((row) => ({
      id: row.id,
      kind: row.kind,
      category: row.category,
      title: row.title,
      description: row.description,
      location: row.location,
      happenedAt: row.happenedAt,
      status: row.status,
      ownerNickname: row.ownerNickname,
    })),
    5,
  );

  return ok({ itemId, count: matches.length, matches });
});
