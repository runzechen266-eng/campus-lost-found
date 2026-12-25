/**
 * 极简内存限流：登录/注册按 IP 计数，防止口令爆破。
 * 单实例足够（课程项目部署在单实例上）；多实例场景应换成 Redis。
 */
type Bucket = { count: number; resetAt: number };

const globalRef = globalThis as unknown as { __LF_RATE__?: Map<string, Bucket> };
const buckets: Map<string, Bucket> = globalRef.__LF_RATE__ || new Map();
globalRef.__LF_RATE__ = buckets;

export function clientIp(req: Request): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'local';
}

export function rateLimit(
  req: Request,
  action: string,
  limit = 10,
  windowMs = 60_000,
): { allowed: boolean; retryAfter: number } {
  if (process.env.RATE_LIMIT_DISABLED === '1') return { allowed: true, retryAfter: 0 };
  const key = `${action}:${clientIp(req)}`;
  const now = Date.now();
  const bucket = buckets.get(key);

  if (!bucket || bucket.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0 };
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return { allowed: false, retryAfter: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfter: 0 };
}

export function resetRateLimit(): void {
  buckets.clear();
}
