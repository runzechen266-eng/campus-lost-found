import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth-server';
import { listItemsByOwner } from '@/lib/repo/items';
import { listClaimsByClaimant } from '@/lib/repo/claims';
import { KIND_LABEL, STATUS_LABEL, CLAIM_STATUS_LABEL } from '@/lib/validation';
import { formatDateTime } from '@/lib/format';

export const dynamic = 'force-dynamic';

export default async function MePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/me');

  const params = await searchParams;
  const tab = params.tab === 'claims' ? 'claims' : 'published';

  const [myItems, myClaims] = await Promise.all([
    listItemsByOwner(user.id),
    listClaimsByClaimant(user.id),
  ]);

  const pendingCount = myClaims.filter((claim) => claim.status === 'pending').length;

  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <div>
            <h2>我的中心</h2>
            <p className="sub">
              {user.nickname}（{user.email}）· 已发布 {myItems.length} 条 · 已提交 {myClaims.length} 条认领申请
            </p>
          </div>
          <Link href="/publish" className="btn btn-primary btn-sm">
            + 发布信息
          </Link>
        </div>

        <div className="tabs">
          <Link href="/me" className={tab === 'published' ? 'active' : ''}>
            我发布的（{myItems.length}）
          </Link>
          <Link href="/me?tab=claims" className={tab === 'claims' ? 'active' : ''}>
            我的认领（{myClaims.length}）
          </Link>
        </div>

        {tab === 'published' ? (
          myItems.length === 0 ? (
            <div className="empty">
              你还没有发布过信息。
              <div style={{ marginTop: 14 }}>
                <Link href="/publish" className="btn btn-primary btn-sm">
                  去发布
                </Link>
              </div>
            </div>
          ) : (
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th style={{ width: 90 }}>类型</th>
                    <th>标题</th>
                    <th style={{ width: 120 }}>状态</th>
                    <th style={{ width: 160 }}>发布时间</th>
                    <th style={{ width: 80 }}>操作</th>
                  </tr>
                </thead>
                <tbody>
                  {myItems.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <span className={`tag tag-${item.kind}`}>{KIND_LABEL[item.kind]}</span>
                      </td>
                      <td>
                        <Link href={`/items/${item.id}`} style={{ fontWeight: 600 }}>
                          {item.title}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {item.category} · {item.location}
                        </div>
                      </td>
                      <td>
                        <span className={`tag tag-${item.status}`}>{STATUS_LABEL[item.status]}</span>
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--muted)' }}>{formatDateTime(item.createdAt)}</td>
                      <td>
                        <Link href={`/items/${item.id}/edit`} style={{ color: 'var(--primary)', fontSize: 13 }}>
                          编辑
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : myClaims.length === 0 ? (
          <div className="empty">
            你还没有提交过认领申请。
            <div style={{ marginTop: 14 }}>
              <Link href="/items?kind=found" className="btn btn-primary btn-sm">
                去看看失物招领
              </Link>
            </div>
          </div>
        ) : (
          <>
            {pendingCount > 0 && (
              <div className="alert alert-ok">有 {pendingCount} 条认领申请正在等待发布者审核。</div>
            )}
            <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
              <table className="table">
                <thead>
                  <tr>
                    <th>物品信息</th>
                    <th>我的说明</th>
                    <th style={{ width: 110 }}>审核状态</th>
                    <th style={{ width: 160 }}>提交时间</th>
                  </tr>
                </thead>
                <tbody>
                  {myClaims.map((claim) => (
                    <tr key={claim.id}>
                      <td>
                        <Link href={`/items/${claim.itemId}`} style={{ fontWeight: 600 }}>
                          {claim.itemTitle}
                        </Link>
                        <div style={{ fontSize: 12, color: 'var(--muted)' }}>
                          {KIND_LABEL[claim.itemKind]} · {STATUS_LABEL[claim.itemStatus]}
                        </div>
                      </td>
                      <td style={{ fontSize: 13, color: '#475467' }}>{claim.message}</td>
                      <td>
                        <span className={`tag tag-${claim.status}`}>{CLAIM_STATUS_LABEL[claim.status]}</span>
                      </td>
                      <td style={{ fontSize: 13, color: 'var(--muted)' }}>{formatDateTime(claim.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
