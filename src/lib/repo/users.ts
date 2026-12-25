import { queryOne } from '../db';
import { iso, type User, type UserWithSecret } from '../types';

type UserRow = {
  id: number;
  email: string;
  nickname: string;
  password_hash: string;
  created_at: Date | string;
};

function toUser(row: UserRow): User {
  return {
    id: row.id,
    email: row.email,
    nickname: row.nickname,
    createdAt: iso(row.created_at),
  };
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('该邮箱已被注册');
    this.name = 'DuplicateEmailError';
  }
}

export async function createUser(input: {
  email: string;
  nickname: string;
  passwordHash: string;
}): Promise<User> {
  const existing = await findUserByEmail(input.email);
  if (existing) throw new DuplicateEmailError();

  const row = await queryOne<UserRow>(
    `INSERT INTO users (email, nickname, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, email, nickname, password_hash, created_at`,
    [input.email, input.nickname, input.passwordHash],
  );
  if (!row) throw new Error('注册失败');
  return toUser(row);
}

export async function findUserByEmail(email: string): Promise<UserWithSecret | null> {
  const row = await queryOne<UserRow>(
    `SELECT id, email, nickname, password_hash, created_at FROM users WHERE email = $1`,
    [email],
  );
  if (!row) return null;
  return { ...toUser(row), passwordHash: row.password_hash };
}

export async function findUserById(id: number): Promise<User | null> {
  const row = await queryOne<UserRow>(
    `SELECT id, email, nickname, password_hash, created_at FROM users WHERE id = $1`,
    [id],
  );
  return row ? toUser(row) : null;
}

export async function countUsers(): Promise<number> {
  const row = await queryOne<{ count: string }>('SELECT COUNT(*)::int AS count FROM users');
  return Number(row?.count ?? 0);
}
