import { POST as registerRoute } from '@/app/api/auth/register/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { POST as createItemRoute } from '@/app/api/items/route';

const BASE = 'http://localhost:3000';

export type CallOptions = {
  method?: string;
  body?: unknown;
  cookie?: string;
  headers?: Record<string, string>;
};

export function makeRequest(path: string, options: CallOptions = {}): Request {
  const headers: Record<string, string> = { ...(options.headers || {}) };
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  if (options.cookie) headers.cookie = options.cookie;
  return new Request(`${BASE}${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

/** 从 Set-Cookie 里取出可直接回传的 cookie 串 */
export function cookieFrom(res: Response): string {
  const raw = res.headers.get('set-cookie') || '';
  return raw.split(';')[0];
}

export async function registerUser(email: string, nickname = '测试同学', password = 'Test12345') {
  const res = await registerRoute(
    makeRequest('/api/auth/register', { method: 'POST', body: { email, nickname, password } }),
  );
  const data = await res.json();
  return { res, data, cookie: cookieFrom(res), user: data.user as { id: number; nickname: string } };
}

export async function loginUser(email: string, password = 'Test12345') {
  const res = await loginRoute(makeRequest('/api/auth/login', { method: 'POST', body: { email, password } }));
  const data = await res.json();
  return { res, data, cookie: cookieFrom(res) };
}

type ItemPayload = {
  kind: 'lost' | 'found';
  category: string;
  title: string;
  description: string;
  location: string;
  happenedAt: string;
  contact?: string;
};

export async function createItem(cookie: string, payload: Partial<ItemPayload> = {}) {
  const body: ItemPayload = {
    kind: 'found',
    category: '电子产品',
    title: '图书馆捡到一只黑色无线耳机',
    description: '在图书馆三楼自习区捡到，充电盒上有一道划痕，品牌是 AirPods。',
    location: '图书馆三楼',
    happenedAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
    contact: '微信 test123',
    ...payload,
  };
  const res = await createItemRoute(makeRequest('/api/items', { method: 'POST', body, cookie }));
  return { res, data: await res.json() };
}
