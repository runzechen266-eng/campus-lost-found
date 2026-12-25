import { beforeEach, describe, expect, it } from 'vitest';
import { truncateAll } from '@/lib/db';
import { createItem, makeRequest, registerUser } from '../helpers';
import { GET as listClaimsRoute, POST as createClaimRoute } from '@/app/api/items/[id]/claims/route';
import { PATCH as decideClaimRoute } from '@/app/api/claims/[id]/route';
import { POST as returnRoute } from '@/app/api/items/[id]/return/route';

const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

beforeEach(async () => {
  await truncateAll();
});

describe('认领申请与状态流转（核心业务闭环）', () => {
  it('完整走通：发布招领 → 他人申请 → 发布者通过 → 确认归还', async () => {
    const owner = await registerUser('owner@example.com', '拾到者');
    const claimant = await registerUser('claimant@example.com', '失主');

    const { data } = await createItem(owner.cookie, { kind: 'found' });
    const itemId = data.item.id as number;

    // 1. 申请人提交认领
    const apply = await createClaimRoute(
      makeRequest(`/api/items/${itemId}/claims`, {
        method: 'POST',
        cookie: claimant.cookie,
        body: { message: '耳机是我的，充电盒内侧贴着一个小熊贴纸，可以核对。' },
      }),
      ctx(itemId),
    );
    expect(apply.status).toBe(201);
    const applied = await apply.json();
    expect(applied.claim.status).toBe('pending');

    // 2. 重复申请被拒绝
    const duplicate = await createClaimRoute(
      makeRequest(`/api/items/${itemId}/claims`, {
        method: 'POST',
        cookie: claimant.cookie,
        body: { message: '再申请一次试试。' },
      }),
      ctx(itemId),
    );
    expect(duplicate.status).toBe(409);

    // 3. 只有发布者能看申请列表
    const forbiddenList = await listClaimsRoute(
      makeRequest(`/api/items/${itemId}/claims`, { cookie: claimant.cookie }),
      ctx(itemId),
    );
    expect(forbiddenList.status).toBe(403);
    const ownerList = await listClaimsRoute(
      makeRequest(`/api/items/${itemId}/claims`, { cookie: owner.cookie }),
      ctx(itemId),
    );
    expect(ownerList.status).toBe(200);

    // 4. 发布者通过申请，物品进入 claimed
    const approve = await decideClaimRoute(
      makeRequest(`/api/claims/${applied.claim.id}`, {
        method: 'PATCH',
        cookie: owner.cookie,
        body: { decision: 'approve' },
      }),
      ctx(applied.claim.id),
    );
    expect(approve.status).toBe(200);
    const approved = await approve.json();
    expect(approved.claim.status).toBe('approved');
    expect(approved.itemStatus).toBe('claimed');

    // 5. 已通过的申请不能被重复处理
    const again = await decideClaimRoute(
      makeRequest(`/api/claims/${applied.claim.id}`, {
        method: 'PATCH',
        cookie: owner.cookie,
        body: { decision: 'reject' },
      }),
      ctx(applied.claim.id),
    );
    expect(again.status).toBe(409);

    // 6. 发布者确认归还
    const returned = await returnRoute(
      makeRequest(`/api/items/${itemId}/return`, { method: 'POST', cookie: owner.cookie }),
      ctx(itemId),
    );
    expect(returned.status).toBe(200);
    const returnedBody = await returned.json();
    expect(returnedBody.item.status).toBe('returned');
  });

  it('通过一条申请后，同一物品的其他待审申请自动驳回', async () => {
    const owner = await registerUser('owner3@example.com', '拾到者');
    const first = await registerUser('first@example.com', '甲');
    const second = await registerUser('second@example.com', '乙');
    const { data } = await createItem(owner.cookie, { kind: 'found' });
    const itemId = data.item.id as number;

    const claimA = await (
      await createClaimRoute(
        makeRequest(`/api/items/${itemId}/claims`, {
          method: 'POST',
          cookie: first.cookie,
          body: { message: '这是我丢的耳机，充电盒有划痕。' },
        }),
        ctx(itemId),
      )
    ).json();
    await createClaimRoute(
      makeRequest(`/api/items/${itemId}/claims`, {
        method: 'POST',
        cookie: second.cookie,
        body: { message: '我也丢过同款耳机，想确认一下。' },
      }),
      ctx(itemId),
    );

    await decideClaimRoute(
      makeRequest(`/api/claims/${claimA.claim.id}`, {
        method: 'PATCH',
        cookie: owner.cookie,
        body: { decision: 'approve' },
      }),
      ctx(claimA.claim.id),
    );

    const list = await (
      await listClaimsRoute(makeRequest(`/api/items/${itemId}/claims`, { cookie: owner.cookie }), ctx(itemId))
    ).json();
    const statuses = list.claims.map((claim: { status: string }) => claim.status).sort();
    expect(statuses).toEqual(['approved', 'rejected']);
  });

  it('不能认领自己发布的信息，也不能对"寻物启事"发起认领', async () => {
    const owner = await registerUser('self@example.com', '本人');
    const { data } = await createItem(owner.cookie, { kind: 'found' });
    const selfClaim = await createClaimRoute(
      makeRequest(`/api/items/${data.item.id}/claims`, {
        method: 'POST',
        cookie: owner.cookie,
        body: { message: '我自己认领自己的东西。' },
      }),
      ctx(data.item.id),
    );
    expect(selfClaim.status).toBe(400);

    const lost = await createItem(owner.cookie, { kind: 'lost', title: '丢失校园卡一张', category: '证件卡片' });
    const other = await registerUser('other@example.com', '路人');
    const lostClaim = await createClaimRoute(
      makeRequest(`/api/items/${lost.data.item.id}/claims`, {
        method: 'POST',
        cookie: other.cookie,
        body: { message: '我捡到了你的卡，请联系我。' },
      }),
      ctx(lost.data.item.id),
    );
    expect(lostClaim.status).toBe(400);
  });

  it('非发布者不能审核认领申请（403）', async () => {
    const owner = await registerUser('owner4@example.com', '拾到者');
    const claimant = await registerUser('claimant4@example.com', '申请人');
    const { data } = await createItem(owner.cookie, { kind: 'found' });
    const claim = await (
      await createClaimRoute(
        makeRequest(`/api/items/${data.item.id}/claims`, {
          method: 'POST',
          cookie: claimant.cookie,
          body: { message: '这应该是我的，麻烦核对一下。' },
        }),
        ctx(data.item.id),
      )
    ).json();

    const res = await decideClaimRoute(
      makeRequest(`/api/claims/${claim.claim.id}`, {
        method: 'PATCH',
        cookie: claimant.cookie,
        body: { decision: 'approve' },
      }),
      ctx(claim.claim.id),
    );
    expect(res.status).toBe(403);
  });
});
