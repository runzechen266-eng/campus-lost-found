import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function RegisterPage() {
  const user = await getCurrentUser();
  if (user) redirect('/me');

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 460 }}>
        <div className="section-head">
          <div>
            <h2>注册账号</h2>
            <p className="sub">校内同学都可免费使用，注册后即可发布与认领</p>
          </div>
        </div>
        <AuthForm mode="register" />
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          已有账号？<Link href="/login" style={{ color: 'var(--primary)' }}>去登录</Link>
        </p>
      </div>
    </section>
  );
}
