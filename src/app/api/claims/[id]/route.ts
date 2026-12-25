import { badRequest, ok, readJson, unauthorized, withApi } from '@/lib/http';
import { readSessionFromRequest } from '@/lib/session';
import { decideClaim } from '@/lib/repo/claims';
import { DomainError } from '@/lib/errors';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = withApi<Ctx>('claims.decide', async (req, ctx) => {
  const session = readSessionFromRequest(req);
  if (!session) return unauthorized();

  const { id } = await ctx.params;
  const claimId = Number(id);
  if (!Number.isInteger(claimId) || claimId <= 0) return badRequest({ id: '无效的申请编号' });

  const body = await readJson(req);
  const decision = body.decision;
  if (decision !== 'approve' && decision !== 'reject') {
    return badRequest({ decision: 'decision 必须是 approve 或 reject' });
  }

  try {
    const result = await decideClaim(claimId, session.uid, decision);
    return ok(result);
  } catch (err) {
    if (err instanceof DomainError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: err.status,
        headers: { 'content-type': 'application/json; charset=utf-8' },
      });
    }
    throw err;
  }
});
