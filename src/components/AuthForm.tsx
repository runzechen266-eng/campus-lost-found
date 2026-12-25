'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function AuthForm({
  mode,
  nextPath,
}: {
  mode: 'login' | 'register';
  nextPath?: string;
}) {
  const router = useRouter();
  const [form, setForm] = useState({ email: '', nickname: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function update(key: keyof typeof form) {
    return (event: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: event.target.value }));
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setErrors({});
    setMessage('');
    setLoading(true);
    try {
      const payload =
        mode === 'register'
          ? { email: form.email, nickname: form.nickname, password: form.password }
          : { email: form.email, password: form.password };
      const res = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErrors(data.fields || {});
        setMessage(data.error || '操作失败，请稍后再试');
        return;
      }
      router.push(nextPath && nextPath.startsWith('/') ? nextPath : '/me');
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

      <div className="field">
        <label htmlFor="email">邮箱</label>
        <input id="email" type="email" autoComplete="email" value={form.email} onChange={update('email')} placeholder="you@example.com" />
        {errors.email && <div className="err">{errors.email}</div>}
      </div>

      {mode === 'register' && (
        <div className="field">
          <label htmlFor="nickname">昵称</label>
          <input id="nickname" value={form.nickname} onChange={update('nickname')} placeholder="同学怎么称呼你" />
          {errors.nickname && <div className="err">{errors.nickname}</div>}
        </div>
      )}

      <div className="field">
        <label htmlFor="password">密码</label>
        <input
          id="password"
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          value={form.password}
          onChange={update('password')}
          placeholder={mode === 'register' ? '至少 8 位，包含字母和数字' : '请输入密码'}
        />
        {errors.password && <div className="err">{errors.password}</div>}
      </div>

      <div className="form-actions">
        <button className="btn btn-primary" disabled={loading}>
          {loading ? '提交中…' : mode === 'login' ? '登录' : '注册并登录'}
        </button>
      </div>
    </form>
  );
}
