import { driverName, ping } from '@/lib/db';
import { json, logEvent } from '@/lib/http';

export const dynamic = 'force-dynamic';

const startedAt = Date.now();

/** 健康检查：给部署平台、监控和 CI 冒烟测试使用，会真实访问一次数据库 */
export async function GET(): Promise<Response> {
  const dbUp = await ping();
  const body = {
    status: dbUp ? 'ok' : 'degraded',
    service: 'campus-lost-found',
    version: process.env.npm_package_version || '1.0.0',
    driver: driverName(),
    db: dbUp ? 'up' : 'down',
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    time: new Date().toISOString(),
  };
  if (!dbUp) logEvent('error', 'health_check_failed', { driver: body.driver });
  return json(body, { status: dbUp ? 200 : 503 });
}
