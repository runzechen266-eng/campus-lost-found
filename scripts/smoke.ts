/**
 * 线上冒烟测试：部署完成后确认真实环境可用
 * 用法：npm run smoke -- https://your-app.vercel.app
 * 或：BASE_URL=https://your-app.vercel.app npm run smoke
 */

const base = (process.argv[2] || process.env.BASE_URL || 'http://localhost:3000').replace(/\/$/, '');

type Check = { name: string; run: () => Promise<string> };

const checks: Check[] = [
  {
    name: 'GET /health',
    run: async () => {
      const res = await fetch(`${base}/api/health`, { cache: 'no-store' });
      const body = (await res.json()) as { status?: string; db?: string; uptime?: number };
      if (res.status !== 200 || body.status !== 'ok') {
        throw new Error(`status=${res.status} body=${JSON.stringify(body)}`);
      }
      return `200 ok, db=${body.db}`;
    },
  },
  {
    name: 'GET / 首页',
    run: async () => {
      const res = await fetch(`${base}/`, { cache: 'no-store' });
      const html = await res.text();
      if (res.status !== 200) throw new Error(`status=${res.status}`);
      if (!/拾光/.test(html)) throw new Error('首页未包含站点标题');
      return '200 首页渲染正常';
    },
  },
  {
    name: 'GET /items 列表页',
    run: async () => {
      const res = await fetch(`${base}/items`, { cache: 'no-store' });
      if (res.status !== 200) throw new Error(`status=${res.status}`);
      return '200 列表页可访问';
    },
  },
  {
    name: 'POST /api/auth/login 演示账号',
    run: async () => {
      const res = await fetch(`${base}/api/auth/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'demo@campus.edu', password: 'Demo12345' }),
      });
      const body = (await res.json()) as { user?: { nickname?: string } };
      if (res.status !== 200 || !body.user) {
        throw new Error(`status=${res.status} body=${JSON.stringify(body)}`);
      }
      return `200 登录成功：${body.user.nickname}`;
    },
  },
  {
    name: 'GET /api/items 列表接口',
    run: async () => {
      const res = await fetch(`${base}/api/items?page=1`, { cache: 'no-store' });
      const body = (await res.json()) as { items?: unknown[]; total?: number };
      if (res.status !== 200 || !Array.isArray(body.items)) {
        throw new Error(`status=${res.status}`);
      }
      return `200 共 ${body.total ?? body.items.length} 条信息`;
    },
  },
  {
    name: 'GET /not-found-404',
    run: async () => {
      const res = await fetch(`${base}/this-page-does-not-exist`, { cache: 'no-store' });
      if (res.status !== 404) throw new Error(`期望 404，实际 ${res.status}`);
      return '404 兜底页生效';
    },
  },
];

async function main() {
  console.log(`冒烟目标：${base}\n`);
  let failed = 0;
  for (const check of checks) {
    try {
      const detail = await check.run();
      console.log(`  PASS  ${check.name}  ${detail}`);
    } catch (err) {
      failed += 1;
      console.log(`  FAIL  ${check.name}  ${(err as Error).message}`);
    }
  }
  console.log(`\n结果：${checks.length - failed}/${checks.length} 通过`);
  process.exit(failed === 0 ? 0 : 1);
}

main();
