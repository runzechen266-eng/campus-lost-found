import { query, queryOne } from '../db';
import { iso, type Item, type ItemFilter } from '../types';
import type { ItemInput } from '../validation';

type ItemRow = {
  id: number;
  owner_id: number;
  owner_nickname?: string;
  kind: Item['kind'];
  category: string;
  title: string;
  description: string;
  location: string;
  happened_at: Date | string;
  contact: string | null;
  status: Item['status'];
  created_at: Date | string;
  updated_at: Date | string;
};

export function toItem(row: ItemRow): Item {
  return {
    id: row.id,
    ownerId: row.owner_id,
    ownerNickname: row.owner_nickname,
    kind: row.kind,
    category: row.category,
    title: row.title,
    description: row.description,
    location: row.location,
    happenedAt: iso(row.happened_at),
    contact: row.contact,
    status: row.status,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  };
}

const SELECT_ITEM = `
  SELECT i.id, i.owner_id, u.nickname AS owner_nickname, i.kind, i.category, i.title,
         i.description, i.location, i.happened_at, i.contact, i.status, i.created_at, i.updated_at
  FROM items i
  JOIN users u ON u.id = i.owner_id
`;

export async function createItem(ownerId: number, input: ItemInput): Promise<Item> {
  const row = await queryOne<ItemRow>(
    `INSERT INTO items (owner_id, kind, category, title, description, location, happened_at, contact)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, owner_id, kind, category, title, description, location, happened_at, contact, status, created_at, updated_at`,
    [
      ownerId,
      input.kind,
      input.category,
      input.title,
      input.description,
      input.location,
      input.happenedAt.toISOString(),
      input.contact,
    ],
  );
  if (!row) throw new Error('发布失败');
  const created = toItem(row);
  return (await getItemById(created.id)) ?? created;
}

export async function getItemById(id: number): Promise<Item | null> {
  const row = await queryOne<ItemRow>(`${SELECT_ITEM} WHERE i.id = $1`, [id]);
  return row ? toItem(row) : null;
}

export async function listItems(filter: ItemFilter): Promise<{
  items: Item[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}> {
  const params: Array<string | number> = [];
  const where: string[] = [];

  const keyword = (filter.keyword || '').trim();
  if (keyword) {
    params.push(`%${keyword.replace(/[%_]/g, '')}%`);
    const idx = params.length;
    where.push(`(i.title ILIKE $${idx} OR i.description ILIKE $${idx} OR i.location ILIKE $${idx})`);
  }
  if (filter.kind === 'lost' || filter.kind === 'found') {
    params.push(filter.kind);
    where.push(`i.kind = $${params.length}`);
  }
  if (filter.category) {
    params.push(filter.category);
    where.push(`i.category = $${params.length}`);
  }
  if (filter.status) {
    params.push(filter.status);
    where.push(`i.status = $${params.length}`);
  } else {
    where.push(`i.status IN ('open','claimed')`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
  const countRow = await queryOne<{ count: string }>(
    `SELECT COUNT(*)::int AS count FROM items i ${whereSql}`,
    params,
  );
  const total = Number(countRow?.count ?? 0);

  const pageSize = Math.min(Math.max(filter.pageSize ?? 9, 1), 50);
  const totalPages = Math.max(Math.ceil(total / pageSize), 1);
  const page = Math.min(Math.max(filter.page ?? 1, 1), totalPages);

  const rows = await query<ItemRow>(
    `${SELECT_ITEM} ${whereSql} ORDER BY i.created_at DESC, i.id DESC LIMIT $${params.length + 1} OFFSET $${
      params.length + 2
    }`,
    [...params, pageSize, (page - 1) * pageSize],
  );

  return { items: rows.map(toItem), total, page, pageSize, totalPages };
}

export async function updateItem(
  id: number,
  ownerId: number,
  input: ItemInput,
): Promise<Item | null> {
  const row = await queryOne<ItemRow>(
    `UPDATE items
     SET kind = $3, category = $4, title = $5, description = $6, location = $7, happened_at = $8, contact = $9, updated_at = now()
     WHERE id = $1 AND owner_id = $2
     RETURNING id, owner_id, kind, category, title, description, location, happened_at, contact, status, created_at, updated_at`,
    [
      id,
      ownerId,
      input.kind,
      input.category,
      input.title,
      input.description,
      input.location,
      input.happenedAt.toISOString(),
      input.contact,
    ],
  );
  if (!row) return null;
  return getItemById(row.id);
}

export async function deleteItem(id: number, ownerId: number): Promise<boolean> {
  const rows = await query<{ id: number }>(
    `DELETE FROM items WHERE id = $1 AND owner_id = $2 RETURNING id`,
    [id, ownerId],
  );
  return rows.length > 0;
}

export async function listItemsByOwner(ownerId: number): Promise<Item[]> {
  const rows = await query<ItemRow>(
    `${SELECT_ITEM} WHERE i.owner_id = $1 ORDER BY i.created_at DESC, i.id DESC`,
    [ownerId],
  );
  return rows.map(toItem);
}

/** 匹配候选池：状态有效、类型相反、排除自己，取最近 60 条 */
export async function listMatchCandidates(item: Item, limit = 60): Promise<Item[]> {
  const opposite = item.kind === 'lost' ? 'found' : 'lost';
  const rows = await query<ItemRow>(
    `${SELECT_ITEM}
     WHERE i.kind = $1 AND i.status IN ('open','claimed') AND i.id <> $2
     ORDER BY i.created_at DESC LIMIT $3`,
    [opposite, item.id, limit],
  );
  return rows.map(toItem);
}

export async function itemStats(): Promise<{
  total: number;
  open: number;
  returned: number;
  lastWeek: number;
}> {
  const row = await queryOne<{ total: string; open: string; returned: string; last_week: string }>(
    `SELECT
       COUNT(*)::int AS total,
       COUNT(*) FILTER (WHERE status IN ('open','claimed'))::int AS open,
       COUNT(*) FILTER (WHERE status = 'returned')::int AS returned,
       COUNT(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS last_week
     FROM items`,
  );
  return {
    total: Number(row?.total ?? 0),
    open: Number(row?.open ?? 0),
    returned: Number(row?.returned ?? 0),
    lastWeek: Number(row?.last_week ?? 0),
  };
}

export async function setItemStatus(id: number, ownerId: number, status: Item['status']): Promise<boolean> {
  const rows = await query<{ id: number }>(
    `UPDATE items SET status = $3, updated_at = now() WHERE id = $1 AND owner_id = $2 RETURNING id`,
    [id, ownerId, status],
  );
  return rows.length > 0;
}
