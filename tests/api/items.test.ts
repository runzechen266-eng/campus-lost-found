import { beforeEach, describe, expect, it } from 'vitest';
import { truncateAll } from '@/lib/db';
import { cookieFrom, createItem, makeRequest, registerUser } from '../helpers';
import { GET as listItemsRoute, POST as createItemRoute } from '@/app/api/items/route';
import { DELETE as deleteItemRoute, PATCH as patchItemRoute } from '@/app/api/items/[id]/route';

const ctx = (id: number | string) => ({ params: Promise.resolve({ id: String(id) }) });

beforeEach(async () => {
  await truncateAll();
});

describe('发布 / 检索 / 权限隔离（接口测试）', () => {
  it('登录用户可以发布信息，返回 201 且默认状态为 open', async () => {
    const { cookie } = await registerUser('owner@example.com', '发布者');
    const { res, data } = await createItem(cookie);
    expect(res.status).toBe(201);
    expect(data.item.title).toContain('无线耳机');
    expect(data.item.status).toBe('open');
    expect(data.item.ownerNickname).toBe('发布者');
  });

  it('标题过短会被拒绝（400），不会写库', async () => {
    const { cookie } = await registerUser('owner2@example.com', '发布者2');
    const res = await createItemRoute(
      makeRequest('/api/items', { method: 'POST', cookie, body: { title: '短' } }),
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.fields.title).toBeTruthy();
  });

  it('可以按关键词与分类检索到刚发布的信息', async () => {
    const { cookie } = await registerUser('search@example.com', '检索者');
    await createItem(cookie, { title: '食堂二楼捡到饭卡', category: '证件卡片', description: '在食堂二楼窗口捡到一张校园卡' });
    await createItem(cookie, { title: '图书馆捡到耳机', category: '电子产品' });

    const byKeyword = await listItemsRoute(makeRequest('/api/items?keyword=饭卡'));
    const keywordData = await byKeyword.json();
    expect(keywordData.total).toBe(1);
    expect(keywordData.items[0].category).toBe('证件卡片');

    const byCategory = await listItemsRoute(makeRequest('/api/items?category=电子产品'));
    const categoryData = await byCategory.json();
    expect(categoryData.total).toBe(1);
    expect(categoryData.items[0].title).toContain('耳机');
  });

  it('他人不能修改或删除我的信息（403），本人可以（200）', async () => {
    const owner = await registerUser('a@example.com', '甲');
    const other = await registerUser('b@example.com', '乙');
    const { data } = await createItem(owner.cookie);
    const itemId = data.item.id as number;

    const body = {
      kind: 'found',
      category: '电子产品',
      title: '（已修改）图书馆捡到黑色耳机',
      description: '在图书馆三楼自习区捡到，充电盒有划痕。',
      location: '图书馆三楼',
      happenedAt: new Date().toISOString(),
    };

    const forbiddenPatch = await patchItemRoute(
      makeRequest(`/api/items/${itemId}`, { method: 'PATCH', cookie: other.cookie, body }),
      ctx(itemId),
    );
    expect(forbiddenPatch.status).toBe(403);

    const forbiddenDelete = await deleteItemRoute(
      makeRequest(`/api/items/${itemId}`, { method: 'DELETE', cookie: other.cookie }),
      ctx(itemId),
    );
    expect(forbiddenDelete.status).toBe(403);

    const ownPatch = await patchItemRoute(
      makeRequest(`/api/items/${itemId}`, { method: 'PATCH', cookie: owner.cookie, body }),
      ctx(itemId),
    );
    expect(ownPatch.status).toBe(200);
    const patched = await ownPatch.json();
    expect(patched.item.title).toContain('已修改');

    const ownDelete = await deleteItemRoute(
      makeRequest(`/api/items/${itemId}`, { method: 'DELETE', cookie: owner.cookie }),
      ctx(itemId),
    );
    expect(ownDelete.status).toBe(200);
  });

  it('智能匹配接口会返回另一侧的高相似候选', async () => {
    const { cookie } = await registerUser('match@example.com', '匹配者');
    await createItem(cookie, {
      kind: 'found',
      category: '电子产品',
      title: '图书馆三楼捡到黑色无线耳机',
      description: '图书馆三楼自习区捡到 AirPods，充电盒有划痕。',
      location: '图书馆三楼',
    });
    const lost = await createItem(cookie, {
      kind: 'lost',
      category: '电子产品',
      title: '丢失一只黑色无线耳机',
      description: '在图书馆三楼自习区丢失 AirPods，充电盒有划痕。',
      location: '图书馆三楼',
    });

    const { GET: matchRoute } = await import('@/app/api/items/[id]/match/route');
    const res = await matchRoute(makeRequest(`/api/items/${lost.data.item.id}/match`), ctx(lost.data.item.id));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.count).toBeGreaterThan(0);
    expect(body.matches[0].match.score).toBeGreaterThan(0.6);
    expect(body.matches[0].match.reasons.length).toBeGreaterThan(0);
  });
});

describe('Cookie 解析工具', () => {
  it('能够从响应头中取出可回传的 Cookie', async () => {
    const res = new Response('{}', { headers: { 'set-cookie': 'sg_session=abc.def; Path=/; HttpOnly' } });
    expect(cookieFrom(res)).toBe('sg_session=abc.def');
  });
});
