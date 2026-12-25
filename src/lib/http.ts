import type { FieldErrors } from './validation';

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(data), { ...init, headers });
}

export function ok(data: unknown = { ok: true }, headers?: HeadersInit): Response {
  return json(data, { status: 200, headers });
}

export function created(data: unknown, headers?: HeadersInit): Response {
  return json(data, { status: 201, headers });
}

export function badRequest(errors: FieldErrors, message = '输入有误'): Response {
  return json({ error: message, fields: errors }, { status: 400 });
}

export function unauthorized(message = '请先登录'): Response {
  return json({ error: message }, { status: 401 });
}

export function forbidden(message = '没有权限执行该操作'): Response {
  return json({ error: message }, { status: 403 });
}

export function notFound(message = '资源不存在'): Response {
  return json({ error: message }, { status: 404 });
}

export function conflict(message: string): Response {
  return json({ error: message }, { status: 409 });
}

export function tooMany(message = '操作过于频繁，请稍后再试'): Response {
  return json({ error: message }, { status: 429 });
}

/** 统一日志：输出结构化 JSON，方便平台日志检索（Vercel / 云服务器均可） */
export function logEvent(level: 'info' | 'warn' | 'error', event: string, data: Record<string, unknown> = {}) {
  if (process.env.LOG_SILENT === '1') return;
  const line = JSON.stringify({ level, event, time: new Date().toISOString(), ...data });
  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

/**
 * 包裹 API 处理函数：统一 try/catch + 500 兜底 + 访问日志
 *
 * 重载说明：Next.js 15.5 在为动态路由生成类型时会取函数「最后一个」参数类型
 * 与 RouteContext 比对，若写成 `ctx?: Ctx` 会得到 `Ctx | undefined`，assignable 检查失败。
 * 因此对外暴露两个重载：调用侧仍可只传 req（测试用），类型侧最后一个签名固定为必传 ctx。
 */
export function withApi<Ctx = unknown>(
  name: string,
  handler: (req: Request, ctx: Ctx) => Promise<Response>,
): {
  (req: Request, ctx?: Ctx): Promise<Response>;
  (req: Request, ctx: Ctx): Promise<Response>;
} {
  const wrapped = async (req: Request, ctx?: Ctx): Promise<Response> => {
    const startedAt = Date.now();
    try {
      const res = await handler(req, ctx as Ctx);
      logEvent('info', 'api_request', {
        api: name,
        method: req.method,
        status: res.status,
        ms: Date.now() - startedAt,
      });
      return res;
    } catch (err) {
      logEvent('error', 'api_error', {
        api: name,
        method: req.method,
        message: err instanceof Error ? err.message : String(err),
        ms: Date.now() - startedAt,
      });
      return json({ error: '服务器开小差了，请稍后重试' }, { status: 500 });
    }
  };

  return wrapped as {
    (req: Request, ctx?: Ctx): Promise<Response>;
    (req: Request, ctx: Ctx): Promise<Response>;
  };
}

export async function readJson(req: Request): Promise<Record<string, unknown>> {
  try {
    const data = await req.json();
    return typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
