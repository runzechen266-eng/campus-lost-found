import './globals.css';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getCurrentUser } from '@/lib/auth-server';
import LogoutButton from '@/components/LogoutButton';

export const metadata: Metadata = {
  title: '拾光 · 校园失物招领',
  description:
    '面向高校师生的失物招领平台：发布寻物启事与失物招领、按分类与地点检索、认领申请与审核流转，并提供智能匹配推荐。',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  return (
    <html lang="zh-CN">
      <body>
        <header className="site-header">
          <div className="container inner">
            <Link href="/" className="brand">
              <span className="logo">拾</span>
              <span>
                拾光
                <small>校园失物招领平台</small>
              </span>
            </Link>

            <nav className="nav">
              <Link href="/">首页</Link>
              <Link href="/items">全部信息</Link>
              <Link href="/items?kind=found">失物招领</Link>
              <Link href="/items?kind=lost">寻物启事</Link>
            </nav>

            <div className="header-right">
              {user ? (
                <>
                  <Link href="/publish" className="btn btn-primary btn-sm">
                    + 发布信息
                  </Link>
                  <Link href="/me" className="btn btn-ghost btn-sm">
                    {user.nickname}
                  </Link>
                  <LogoutButton />
                </>
              ) : (
                <>
                  <Link href="/login" className="btn btn-ghost btn-sm">
                    登录
                  </Link>
                  <Link href="/register" className="btn btn-primary btn-sm">
                    注册
                  </Link>
                </>
              )}
            </div>
          </div>
        </header>

        <main>{children}</main>

        <footer className="site-footer">
          <div className="container inner">
            <span>拾光 · 校园失物招领平台｜Vibe Coding 大模型驱动开发综合实训作品</span>
            <span>25 软件工程 B 班 · 陈润泽 · 25551119056</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
