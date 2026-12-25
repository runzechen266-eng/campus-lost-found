import { describe, expect, it } from 'vitest';
import { GET as healthRoute } from '@/app/api/health/route';
import { GET as listRoute } from '@/app/api/items/route';

describe('健康检查与基础可用性', () => {
  it('/api/health 返回 200、status=ok 且数据库探活成功', async () => {
    const res = await healthRoute();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(body.db).toBe('up');
    expect(body.service).toBe('campus-lost-found');
    expect(['pglite', 'postgres']).toContain(body.driver);
  });

  it('列表接口在空库时也能正常响应（total=0，不报 500）', async () => {
    const res = await listRoute(new Request('http://localhost:3000/api/items'));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(body.items)).toBe(true);
  });
});
