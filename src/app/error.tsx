'use client';

import { useEffect } from 'react';

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[route-error]', error.digest || error.message);
  }, [error]);

  return (
    <section className="section">
      <div className="container">
        <div className="error-page">
          <div>
            <div className="code">500</div>
            <h1 style={{ marginTop: 12 }}>页面暂时加载失败</h1>
            <p>错误编号：{error.digest || 'unknown'}。可以点重试，或稍后再来。</p>
            <button className="btn btn-primary" onClick={reset}>
              重试
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
