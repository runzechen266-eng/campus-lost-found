import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="section">
      <div className="container">
        <div className="error-page">
          <div>
            <div className="code">404</div>
            <h1 style={{ marginTop: 12 }}>这条信息可能已经被领走了</h1>
            <p>页面不存在，或者内容已被发布者删除。</p>
            <Link href="/items" className="btn btn-primary">
              返回全部信息
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
