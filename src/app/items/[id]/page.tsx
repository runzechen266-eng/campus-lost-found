import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getItemById, listMatchCandidates } from '@/lib/repo/items';
import { listClaimsByItem } from '@/lib/repo/claims';
import { getCurrentUser } from '@/lib/auth-server';
import { KIND_LABEL, STATUS_LABEL } from '@/lib/validation';
import { formatDateTime } from '@/lib/format';
import { pickTopMatches } from '@/lib/matching';
import ClaimForm from '@/components/ClaimForm';
import OwnerPanel from '@/components/OwnerPanel';

export const dynamic = 'force-dynamic';

export default async function ItemDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const itemId = Number(id);
  const item = await getItemById(itemId);
  if (!item) notFound();

  const user = await getCurrentUser();
  const isOwner = Boolean(user && user.id === item.ownerId);
  const claims = isOwner ? await listClaimsByItem(item.id) : [];

  const matches =
    item.status === 'open' || item.status === 'claimed'
      ? pickTopMatches(
          {
            kind: item.kind,
            category: item.category,
            title: item.title,
            description: item.description,
            location: item.location,
            happenedAt: item.happenedAt,
          },
          (await listMatchCandidates(item)).map((row) => ({
            id: row.id,
            kind: row.kind,
            category: row.category,
            title: row.title,
            description: row.description,
            location: row.location,
            happenedAt: row.happenedAt,
            status: row.status,
          })),
        )
      : [];

  const canClaim =
    Boolean(user) && !isOwner && item.kind === 'found' && item.status === 'open';

  return (
    <section className="section">
      <div className="container">
        <p style={{ fontSize: 13, color: 'var(--muted)', marginBottom: 12 }}>
          <Link href="/items">全部信息</Link> / {KIND_LABEL[item.kind]}
        </p>

        <div className="detail-grid">
          <article className="card">
            <div className="detail-head">
              <span className={`tag tag-${item.kind}`}>{KIND_LABEL[item.kind]}</span>
              <span className="tag tag-cat">{item.category}</span>
              <span className={`tag tag-${item.status}`}>{STATUS_LABEL[item.status]}</span>
            </div>
            <h1>{item.title}</h1>
            <p className="detail-body">{item.description}</p>

            <dl className="kv">
              <dt>地点</dt>
              <dd>{item.location}</dd>
              <dt>发生时间</dt>
              <dd>{formatDateTime(item.happenedAt)}</dd>
              <dt>发布者</dt>
              <dd>{item.ownerNickname || `用户 ${item.ownerId}`}</dd>
              <dt>发布时间</dt>
              <dd>{formatDateTime(item.createdAt)}</dd>
              <dt>联系方式</dt>
              <dd>
                {item.contact
                  ? user
                    ? item.contact
                    : '登录后可查看'
                  : '未填写，可通过认领申请联系'}
              </dd>
            </dl>
          </article>

          <aside>
            {isOwner && <OwnerPanel item={item} claims={claims} />}

            {canClaim && (
              <div className="card side-card">
                <h3>这是我丢的东西</h3>
                <ClaimForm itemId={item.id} />
              </div>
            )}

            {!user && (
              <div className="card side-card">
                <h3>想认领？先登录</h3>
                <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                  登录后可以提交认领申请、查看联系方式，也能发布自己的寻物启事。
                </p>
                <div className="form-actions">
                  <Link href="/login" className="btn btn-primary btn-sm">
                    去登录
                  </Link>
                  <Link href="/register" className="btn btn-ghost btn-sm">
                    注册账号
                  </Link>
                </div>
              </div>
            )}

            <div className="card side-card">
              <h3>
                智能匹配
                <span className="tag tag-cat">{matches.length} 条</span>
              </h3>
              {matches.length === 0 ? (
                <p style={{ fontSize: 13, color: 'var(--muted)' }}>
                  暂时没有找到高相似度的{item.kind === 'lost' ? '失物招领' : '寻物启事'}，有新信息发布后会自动出现在这里。
                </p>
              ) : (
                matches.map((match) => (
                  <Link key={match.id} href={`/items/${match.id}`} className="match-row">
                    <div className="head">
                      <span className="title">{match.title}</span>
                      <span className="score">{Math.round(match.match.score * 100)}%</span>
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                      {match.location} · {formatDateTime(match.happenedAt)}
                    </div>
                    <div className="reasons">
                      {match.match.reasons.map((reason) => (
                        <span key={reason} className="reason">
                          {reason}
                        </span>
                      ))}
                    </div>
                  </Link>
                ))
              )}
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}
