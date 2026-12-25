import Link from 'next/link';
import { redirect } from 'next/navigation';
import AuthForm from '@/components/AuthForm';
import { getCurrentUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const next = typeof params.next === 'string' ? params.next : '';
  const user = await getCurrentUser();
  if (user) redirect(next || '/me');

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 460 }}>
        <div className="section-head">
          <div>
            <h2>登录</h2>
            <p className="sub">登录后才能发布信息、提交认领申请</p>
          </div>
        </div>
        <AuthForm mode="login" nextPath={next} />
        <p style={{ marginTop: 14, fontSize: 13, color: 'var(--muted)' }}>
          还没有账号？<Link href="/register" style={{ color: 'var(--primary)' }}>立即注册</Link>
        </p>
      </div>
    </section>
  );
}
