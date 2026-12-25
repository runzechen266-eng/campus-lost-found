import { beforeEach, describe, expect, it } from 'vitest';
import { truncateAll } from '@/lib/db';
import { makeRequest, registerUser, loginUser } from '../helpers';
import { POST as logoutRoute } from '@/app/api/auth/logout/route';
import { POST as createItemRoute } from '@/app/api/items/route';

beforeEach(async () => {
  await truncateAll();
});

describe('注册 / 登录 / 鉴权（接口测试）', () => {
  it('注册成功返回 201 与用户信息，并下发 httpOnly 会话 Cookie', async () => {
    const { res, data, cookie } = await registerUser('alice@example.com', '爱丽丝');
    expect(res.status).toBe(201);
    expect(data.user.email).toBe('alice@example.com');
    expect(data.user.nickname).toBe('爱丽丝');
    expect(cookie.startsWith('sg_session=')).toBe(true);

    const setCookie = res.headers.get('set-cookie') || '';
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Lax');
  });

  it('重复邮箱注册返回 409', async () => {
    await registerUser('bob@example.com');
    const second = await registerUser('bob@example.com');
    expect(second.res.status).toBe(409);
  });

  it('密码不符合规则时返回 400 并给出字段级错误', async () => {
    const res = await registerUser('weak@example.com', '弱密码', 'abc');
    expect(res.res.status).toBe(400);
    expect(res.data.fields.password).toBeTruthy();
  });

  it('密码错误返回 401，密码正确返回 200 并携带 Cookie', async () => {
    await registerUser('carol@example.com', '卡罗', 'Test12345');
    const wrong = await loginUser('carol@example.com', 'Wrong12345');
    expect(wrong.res.status).toBe(401);

    const right = await loginUser('carol@example.com', 'Test12345');
    expect(right.res.status).toBe(200);
    expect(right.cookie.startsWith('sg_session=')).toBe(true);
  });

  it('未登录调用发布接口返回 401，退出登录后 Cookie 失效', async () => {
    const anonymous = await createItemRoute(makeRequest('/api/items', { method: 'POST', body: {} }));
    expect(anonymous.status).toBe(401);

    const logout = await logoutRoute(makeRequest('/api/auth/logout', { method: 'POST' }));
    expect(logout.status).toBe(200);
    expect(logout.headers.get('set-cookie') || '').toContain('Max-Age=0');
  });
});
