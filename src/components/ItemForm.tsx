'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CATEGORIES } from '@/lib/matching';
import { toDatetimeLocal } from '@/lib/format';
import type { Item } from '@/lib/types';

type Props = {
  mode: 'create' | 'edit';
  item?: Item;
};

export default function ItemForm({ mode, item }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({
    kind: item?.kind ?? 'found',
    category: item?.category ?? CATEGORIES[0],
    title: item?.title ?? '',
    location: item?.location ?? '',
    happenedAt: toDatetimeLocal(item?.happenedAt ?? new Date()),
    description: item?.description ?? '',
    contact: item?.contact ?? '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function set<K extends keyof typeof form>(key: K, value: (typeof form)[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setMessage('');
    setLoading(true);
    try {
      const payload = {
        ...form,
        happenedAt: form.happenedAt ? new Date(form.happenedAt).toISOString() : '',
      };
      const res = await fetch(mode === 'create' ? '/api/items' : `/api/items/${item?.id}`, {
        method: mode === 'create' ? 'POST' : 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fields || {});
        setMessage(data.error || '保存失败，请检查输入');
        return;
      }
      const id = data.item?.id ?? item?.id;
      router.push(`/items/${id}`);
      router.refresh();
    } catch {
      setMessage('网络异常，请稍后再试');
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="form-card" onSubmit={submit}>
      {message && <div className="alert alert-error">{message}</div>}

      <div className="field-row">
        <div className="field">
          <label htmlFor="kind">信息类型</label>
          <select id="kind" value={form.kind} onChange={(event) => set('kind', event.target.value as 'lost' | 'found')}>
            <option value="found">失物招领（我捡到了东西）</option>
            <option value="lost">寻物启事（我丢了东西）</option>
          </select>
          <div className="hint">类型填反会直接影响智能匹配结果</div>
          {errors.kind && <div className="err">{errors.kind}</div>}
        </div>

        <div className="field">
          <label htmlFor="category">物品分类</label>
          <select id="category" value={form.category} onChange={(event) => set('category', event.target.value)}>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category}
              </option>
            ))}
          </select>
          {errors.category && <div className="err">{errors.category}</div>}
        </div>
      </div>

      <div className="field">
        <label htmlFor="title">标题</label>
        <input
          id="title"
          value={form.title}
          onChange={(event) => set('title', event.target.value)}
          placeholder="例如：图书馆三楼捡到一只黑色无线耳机"
          maxLength={60}
        />
        {errors.title && <div className="err">{errors.title}</div>}
      </div>

      <div className="field-row">
        <div className="field">
          <label htmlFor="location">地点</label>
          <input
            id="location"
            value={form.location}
            onChange={(event) => set('location', event.target.value)}
            placeholder="例如：图书馆三楼自习区"
            maxLength={40}
          />
          {errors.location && <div className="err">{errors.location}</div>}
        </div>

        <div className="field">
          <label htmlFor="happenedAt">丢失 / 拾获时间</label>
          <input
            id="happenedAt"
            type="datetime-local"
            value={form.happenedAt}
            onChange={(event) => set('happenedAt', event.target.value)}
          />
          {errors.happenedAt && <div className="err">{errors.happenedAt}</div>}
        </div>
      </div>

      <div className="field">
        <label htmlFor="description">详细描述</label>
        <textarea
          id="description"
          value={form.description}
          onChange={(event) => set('description', event.target.value)}
          placeholder="颜色、品牌、外观特征、里面有什么……描述越具体，越容易被匹配到"
          maxLength={800}
        />
        {errors.description && <div className="err">{errors.description}</div>}
      </div>

      <div className="field">
        <label htmlFor="contact">联系方式（可选，仅登录用户可见）</label>
        <input
          id="contact"
          value={form.contact}
          onChange={(event) => set('contact', event.target.value)}
          placeholder="微信 / 手机号 / 宿舍号"
          maxLength={60}
        />
        {errors.contact && <div className="err">{errors.contact}</div>}
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" disabled={loading}>
          {loading ? '保存中…' : mode === 'create' ? '发布信息' : '保存修改'}
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => router.back()}>
          取消
        </button>
      </div>
    </form>
  );
}
