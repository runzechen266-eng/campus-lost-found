'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function ClaimForm({ itemId }: { itemId: number }) {
  const router = useRouter();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch(`/api/items/${itemId}/claims`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || '提交失败，请稍后再试');
        return;
      }
      setMessage('');
      router.refresh();
    } catch {
      setError('网络异常，请稍后再试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={submit} className="side-card">
      <div className="field">
        <label htmlFor="claim-message">申请认领</label>
        <textarea
          id="claim-message"
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder="说明物品的独有特征（如颜色、贴纸、内物），方便对方核对"
          maxLength={300}
        />
        <div className="hint">5~300 字，发布者审核通过后即可联系取回</div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      <div className="form-actions">
        <button className="btn btn-primary" disabled={loading}>
          {loading ? '提交中…' : '提交认领申请'}
        </button>
      </div>
    </form>
  );
}
