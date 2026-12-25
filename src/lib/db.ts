/**
 * 数据访问层：一套 SQL，两种执行器
 * - 线上：DATABASE_URL 存在时走 PostgreSQL（托管库，如 Neon / Supabase / 自建）
 * - 本地与测试：没有 DATABASE_URL 时走 PGlite（同版本 PostgreSQL 的 WASM 内核，落盘到 ./data/pgdata）
 * 这样本地开发、自动化测试、线上环境使用同一份 SQL 与同一套业务代码，避免"本地能跑线上不行"。
 */
import type { Pool, PoolClient } from 'pg';

export type SqlValue = string | number | boolean | null | Date;
export type Executor = { query: (sql: string, params?: SqlValue[]) => Promise<any[]> };

type DbState = {
  pool?: Pool;
  pgLoading?: Promise<Pool>;
  pglite?: any;
  pgliteLoading?: Promise<any>;
  schema?: Promise<void>;
};

const globalRef = globalThis as unknown as { __LF_DB__?: DbState };

function state(): DbState {
  if (!globalRef.__LF_DB__) globalRef.__LF_DB__ = {};
  return globalRef.__LF_DB__;
}

export function driverName(): 'postgres' | 'pglite' {
  return process.env.DATABASE_URL ? 'postgres' : 'pglite';
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY,
  email text NOT NULL UNIQUE,
  nickname text NOT NULL,
  password_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS items (
  id serial PRIMARY KEY,
  owner_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('lost','found')),
  category text NOT NULL,
  title text NOT NULL,
  description text NOT NULL,
  location text NOT NULL,
  happened_at timestamptz NOT NULL,
  contact text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','claimed','returned','closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS claims (
  id serial PRIMARY KEY,
  item_id integer NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  claimant_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_items_status_created ON items (status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_items_kind_category ON items (kind, category);
CREATE INDEX IF NOT EXISTS idx_items_owner ON items (owner_id);
CREATE INDEX IF NOT EXISTS idx_claims_item ON claims (item_id);
CREATE INDEX IF NOT EXISTS idx_claims_claimant ON claims (claimant_id);
`;

async function getPool(): Promise<Pool> {
  const s = state();
  if (s.pool) return s.pool;
  if (!s.pgLoading) {
    s.pgLoading = (async () => {
      const { Pool } = await import('pg');
      const url = process.env.DATABASE_URL as string;
      // 托管 Postgres 一般要求 SSL；连接串里带 sslmode=require 时显式开启
      const needSsl = /sslmode=(require|verify-full|verify-ca)/.test(url);
      const pool = new Pool({
        connectionString: url.replace(/[?&]sslmode=[^&]*/g, ''),
        ssl: needSsl ? { rejectUnauthorized: false } : undefined,
        max: 5,
        idleTimeoutMillis: 10_000,
      });
      s.pool = pool;
      return pool;
    })();
  }
  return s.pgLoading;
}

async function getPglite(): Promise<any> {
  const s = state();
  if (s.pglite) return s.pglite;
  if (!s.pgliteLoading) {
    s.pgliteLoading = (async () => {
      const { PGlite } = await import('@electric-sql/pglite');
      const target = process.env.DATABASE_PATH || 'file://./data/pgdata';
      // PGlite 只会创建最后一级目录，父目录需要自己保证存在
      if (target.startsWith('file://')) {
        const { mkdirSync } = await import('node:fs');
        const dir = target.replace('file://', '');
        mkdirSync(dir.replace(/\/[^/]+$/, ''), { recursive: true });
      }
      const db = target === 'memory' ? new PGlite('memory://') : new PGlite(target);
      s.pglite = db;
      return db;
    })();
  }
  return s.pgliteLoading;
}

export async function ensureSchema(): Promise<void> {
  const s = state();
  if (!s.schema) {
    s.schema = (async () => {
      if (driverName() === 'postgres') {
        const pool = await getPool();
        await pool.query(SCHEMA_SQL);
      } else {
        const db = await getPglite();
        await db.exec(SCHEMA_SQL);
      }
    })();
  }
  return s.schema;
}

/** 执行 SQL，返回行数组 */
export async function query<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T[]> {
  await ensureSchema();
  if (driverName() === 'postgres') {
    const pool = await getPool();
    const res = await pool.query(sql, params as any[]);
    return res.rows as T[];
  }
  const db = await getPglite();
  const res = await db.query(sql, params);
  return res.rows as T[];
}

/** 执行 SQL，返回首行或 null */
export async function queryOne<T = Record<string, unknown>>(
  sql: string,
  params: SqlValue[] = [],
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

/**
 * 事务：审批认领这类"一次要改多张表"的操作必须整体成功或整体回滚
 */
export async function withTransaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
  await ensureSchema();
  if (driverName() === 'postgres') {
    const pool = await getPool();
    const client: PoolClient = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn({
        query: async (sql, params = []) => (await client.query(sql, params as any[])).rows,
      });
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
  const db = await getPglite();
  return db.transaction(async (tx: any) =>
    fn({
      query: async (sql, params = []) => (await tx.query(sql, params)).rows,
    }),
  );
}

/** 健康检查用：真实执行一条查询，确认数据库可用 */
export async function ping(): Promise<boolean> {
  try {
    const rows = await query<{ ok: number }>('SELECT 1 AS ok');
    return rows[0]?.ok === 1;
  } catch {
    return false;
  }
}

/** 仅供测试使用：清空数据 */
export async function truncateAll(): Promise<void> {
  await ensureSchema();
  await query('TRUNCATE TABLE claims, items, users RESTART IDENTITY CASCADE');
}

/** 仅供测试使用：关闭连接 */
export async function closeDb(): Promise<void> {
  const s = state();
  if (s.pool) {
    await s.pool.end();
    s.pool = undefined;
  }
  if (s.pglite) {
    await s.pglite.close?.();
    s.pglite = undefined;
  }
  s.schema = undefined;
  s.pgLoading = undefined;
  s.pgliteLoading = undefined;
}
