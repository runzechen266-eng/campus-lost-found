'use client';

import { useEffect } from 'react';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // 前端只记录摘要，完整堆栈在服务端日志里
    console.error('[client-error]', error.digest || error.message);
  }, [error]);

  return (
    <html lang="zh-CN">
      <body>
        <div style={{ padding: '80px 20px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
          <h1 style={{ fontSize: 28 }}>500 · 服务开小差了</h1>
          <p style={{ color: '#667085' }}>错误编号：{error.digest || 'unknown'}</p>
          <button
            onClick={reset}
            style={{
              marginTop: 16,
              padding: '10px 18px',
              borderRadius: 10,
              border: 'none',
              background: '#0f766e',
              color: '#fff',
              cursor: 'pointer',
            }}
          >
            重试
          </button>
        </div>
      </body>
    </html>
  );
}
