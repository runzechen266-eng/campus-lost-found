/**
 * 会话（Cookie + HMAC 签名）。
 * 不引入第三方 JWT 库：签名、过期校验都在这里完成，token 只放在 httpOnly Cookie 里，前端 JS 读不到。
 */
import crypto from 'node:crypto';

export const SESSION_COOKIE = 'sg_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 天

export type SessionPayload = { uid: number; exp: number };

function secret(): string {
  const value = process.env.SESSION_SECRET;
  if (value && value.length >= 16) return value;
  if (process.env.NODE_ENV === 'production' && process.env.NEXT_PHASE !== 'phase-production-build') {
    throw new Error('SESSION_SECRET 未配置：线上必须注入至少 16 位的随机密钥');
  }
  // 仅本地开发/测试兜底，线上会因为上面的判断直接报错，不会悄悄用弱密钥
  return 'local-dev-only-secret-please-set-SESSION_SECRET';
}

function sign(payload: string): string {
  return crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
}

export function createSessionToken(uid: number, ttlSeconds = SESSION_TTL_SECONDS): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, exp: Math.floor(Date.now() / 1000) + ttlSeconds }),
  ).toString('base64url');
  return `${payload}.${sign(payload)}`;
}

export function verifySessionToken(token: string | null | undefined): SessionPayload | null {
  if (!token || !token.includes('.')) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;

  const expected = sign(payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as SessionPayload;
    if (typeof data.uid !== 'number' || typeof data.exp !== 'number') return null;
    if (data.exp * 1000 < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

/** 生成 Set-Cookie 字符串（API 路由返回时使用，便于脱离 Next 运行时做测试） */
export function buildSessionCookie(token: string, maxAge = SESSION_TTL_SECONDS): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAge}`,
  ];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  return parts.join('; ');
}

export function buildLogoutCookie(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}

/** 从原始请求头中解析会话（API 路由与自动化测试共用） */
export function readSessionFromRequest(req: Request): SessionPayload | null {
  const cookieHeader = req.headers.get('cookie') || '';
  const target = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!target) return null;
  return verifySessionToken(decodeURIComponent(target.slice(SESSION_COOKIE.length + 1)));
}
