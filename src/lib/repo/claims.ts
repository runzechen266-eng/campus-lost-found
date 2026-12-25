import { query, queryOne, withTransaction } from '../db';
import { DomainError } from '../errors';
import { iso, type Claim } from '../types';

type ClaimRow = {
  id: number;
  item_id: number;
  claimant_id: number;
  claimant_nickname?: string;
  message: string;
  status: Claim['status'];
  created_at: Date | string;
  decided_at: Date | string | null;
};

function toClaim(row: ClaimRow): Claim {
  return {
    id: row.id,
    itemId: row.item_id,
    claimantId: row.claimant_id,
    claimantNickname: row.claimant_nickname,
    message: row.message,
    status: row.status,
    createdAt: iso(row.created_at),
    decidedAt: row.decided_at ? iso(row.decided_at) : null,
  };
}

const SELECT_CLAIM = `
  SELECT c.id, c.item_id, c.claimant_id, u.nickname AS claimant_nickname, c.message,
         c.status, c.created_at, c.decided_at
  FROM claims c
  JOIN users u ON u.id = c.claimant_id
`;

/** 提交认领申请：只能对"招领"类信息、且信息仍在进行中、且不能认领自己发布的 */
export async function createClaim(itemId: number, claimantId: number, message: string): Promise<Claim> {
  const item = await queryOne<{ id: number; owner_id: number; kind: string; status: string }>(
    `SELECT id, owner_id, kind, status FROM items WHERE id = $1`,
    [itemId],
  );
  if (!item) throw new DomainError(404, '该信息不存在或已被删除');
  if (item.owner_id === claimantId) throw new DomainError(400, '不能认领自己发布的信息');
  if (item.kind !== 'found') throw new DomainError(400, '只能对"失物招领"信息发起认领');
  if (item.status !== 'open') throw new DomainError(409, '该物品已被认领或已结束，无法继续申请');

  const duplicated = await queryOne<{ id: number }>(
    `SELECT id FROM claims WHERE item_id = $1 AND claimant_id = $2 AND status IN ('pending','approved')`,
    [itemId, claimantId],
  );
  if (duplicated) throw new DomainError(409, '你已经提交过认领申请，请等待对方审核');

  const row = await queryOne<ClaimRow>(
    `INSERT INTO claims (item_id, claimant_id, message) VALUES ($1, $2, $3)
     RETURNING id, item_id, claimant_id, message, status, created_at, decided_at`,
    [itemId, claimantId, message],
  );
  if (!row) throw new DomainError(500, '提交失败，请稍后重试');
  return toClaim(row);
}

export async function listClaimsByItem(itemId: number): Promise<Claim[]> {
  const rows = await query<ClaimRow>(
    `${SELECT_CLAIM} WHERE c.item_id = $1 ORDER BY c.created_at DESC`,
    [itemId],
  );
  return rows.map(toClaim);
}

export async function listClaimsByClaimant(claimantId: number): Promise<
  Array<Claim & { itemTitle: string; itemKind: string; itemStatus: string }>
> {
  const rows = await query<
    ClaimRow & { item_title: string; item_kind: string; item_status: string }
  >(
    `SELECT c.id, c.item_id, c.claimant_id, c.message, c.status, c.created_at, c.decided_at,
            i.title AS item_title, i.kind AS item_kind, i.status AS item_status
     FROM claims c JOIN items i ON i.id = c.item_id
     WHERE c.claimant_id = $1 ORDER BY c.created_at DESC`,
    [claimantId],
  );
  return rows.map((row) => ({
    ...toClaim(row),
    itemTitle: row.item_title,
    itemKind: row.item_kind,
    itemStatus: row.item_status,
  }));
}

/**
 * 审核认领：仅发布者可操作。
 * 通过后：本条 approved、物品进入 claimed、同一物品其余待审申请自动驳回（一个物品只归一个人）。
 */
export async function decideClaim(
  claimId: number,
  deciderId: number,
  decision: 'approve' | 'reject',
): Promise<{ claim: Claim; itemId: number; itemStatus: string }> {
  return withTransaction(async (tx) => {
    const claimRow = await tx.query(
      `SELECT c.id, c.item_id, c.status, i.owner_id, i.status AS item_status
       FROM claims c JOIN items i ON i.id = c.item_id WHERE c.id = $1`,
      [claimId],
    );
    const claim = claimRow[0] as
      | { id: number; item_id: number; status: string; owner_id: number; item_status: string }
      | undefined;
    if (!claim) throw new DomainError(404, '认领申请不存在');
    if (claim.owner_id !== deciderId) throw new DomainError(403, '只有信息发布者可以审核认领申请');
    if (claim.status !== 'pending') throw new DomainError(409, '该申请已被处理，无需重复操作');

    if (decision === 'approve') {
      if (claim.item_status !== 'open') throw new DomainError(409, '物品状态已变化，无法通过申请');
      await tx.query(`UPDATE claims SET status = 'approved', decided_at = now() WHERE id = $1`, [claim.id]);
      await tx.query(
        `UPDATE claims SET status = 'rejected', decided_at = now()
         WHERE item_id = $1 AND id <> $2 AND status = 'pending'`,
        [claim.item_id, claim.id],
      );
      await tx.query(`UPDATE items SET status = 'claimed', updated_at = now() WHERE id = $1`, [
        claim.item_id,
      ]);
    } else {
      await tx.query(`UPDATE claims SET status = 'rejected', decided_at = now() WHERE id = $1`, [claim.id]);
    }

    const updated = await tx.query(
      `${SELECT_CLAIM} WHERE c.id = $1`,
      [claim.id],
    );
    const itemStatus = decision === 'approve' ? 'claimed' : claim.item_status;
    return {
      claim: toClaim(updated[0] as ClaimRow),
      itemId: claim.item_id,
      itemStatus,
    };
  });
}

/** 发布者确认物品已归还 */
export async function markReturned(itemId: number, ownerId: number): Promise<void> {
  const item = await queryOne<{ id: number; owner_id: number; status: string }>(
    `SELECT id, owner_id, status FROM items WHERE id = $1`,
    [itemId],
  );
  if (!item) throw new DomainError(404, '该信息不存在');
  if (item.owner_id !== ownerId) throw new DomainError(403, '只有发布者可以确认归还');
  if (item.status === 'returned') return;
  if (item.status === 'open') throw new DomainError(409, '还没有通过审核的认领申请');

  await withTransaction(async (tx) => {
    await tx.query(`UPDATE items SET status = 'returned', updated_at = now() WHERE id = $1`, [itemId]);
    await tx.query(
      `UPDATE claims SET decided_at = COALESCE(decided_at, now()) WHERE item_id = $1 AND status = 'approved'`,
      [itemId],
    );
  });
}

export async function countClaimsForItem(itemId: number): Promise<number> {
  const row = await queryOne<{ count: string }>(
    `SELECT COUNT(*)::int AS count FROM claims WHERE item_id = $1`,
    [itemId],
  );
  return Number(row?.count ?? 0);
}
