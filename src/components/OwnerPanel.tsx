'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Claim, Item } from '@/lib/types';
import { CLAIM_STATUS_LABEL } from '@/lib/validation';
import { formatDateTime } from '@/lib/format';

type Props = {
  item: Item;
  claims: Claim[];
};

export default function OwnerPanel({ item, claims }: Props) {
  const router = useRouter();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string>('');

  async function decide(claimId: number, decision: 'approve' | 'reject') {
    setBusy(`claim-${claimId}`);
    setError('');
    try {
      const res = await fetch(`/api/claims/${claimId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || '操作失败');
      router.refresh();
    } catch {
      setError('网络异常，请稍后再试');
    } finally {
      setBusy('');
    }
  }

  async function confirmReturned() {
    setBusy('returned');
    setError('');
    try {
      const res = await fetch(`/api/items/${item.id}/return`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) setError(data.error || '操作失败');
      router.refresh();
    } catch {
      setError('网络异常，请稍后再试');
    } finally {
      setBusy('');
    }
  }

  async function remove() {
    if (!window.confirm('确定要删除这条信息吗？删除后不可恢复。')) return;
    setBusy('delete');
    setError('');
    try {
      const res = await fetch(`/api/items/${item.id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || '删除失败');
        return;
      }
      router.push('/me');
      router.refresh();
    } catch {
      setError('网络异常，请稍后再试');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="card side-card">
      <h3>发布者管理</h3>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="form-actions" style={{ flexWrap: 'wrap', marginTop: 0 }}>
        <a className="btn btn-ghost btn-sm" href={`/items/${item.id}/edit`}>
          编辑信息
        </a>
        {item.status === 'claimed' && (
          <button className="btn btn-primary btn-sm" onClick={confirmReturned} disabled={busy === 'returned'}>
            {busy === 'returned' ? '处理中…' : '确认已归还'}
          </button>
        )}
        {item.status === 'open' && (
          <button className="btn btn-danger btn-sm" onClick={remove} disabled={busy === 'delete'}>
            {busy === 'delete' ? '删除中…' : '删除信息'}
          </button>
        )}
      </div>

      <h3 style={{ marginTop: 20 }}>认领申请（{claims.length}）</h3>
      {claims.length === 0 ? (
        <p style={{ color: 'var(--muted)', fontSize: 13 }}>还没有人提交认领申请。</p>
      ) : (
        <div>
          {claims.map((claim) => (
            <div key={claim.id} className="match-row" style={{ background: '#fff' }}>
              <div className="head">
                <span className="title">{claim.claimantNickname || `用户 ${claim.claimantId}`}</span>
                <span className={`tag tag-${claim.status}`}>{CLAIM_STATUS_LABEL[claim.status]}</span>
              </div>
              <p style={{ fontSize: 13, color: '#475467', marginTop: 6 }}>{claim.message}</p>
              <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 6 }}>
                {formatDateTime(claim.createdAt)}
              </div>
              {claim.status === 'pending' && item.status === 'open' && (
                <div className="form-actions" style={{ marginTop: 10 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={busy === `claim-${claim.id}`}
                    onClick={() => decide(claim.id, 'approve')}
                  >
                    通过
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    disabled={busy === `claim-${claim.id}`}
                    onClick={() => decide(claim.id, 'reject')}
                  >
                    驳回
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
