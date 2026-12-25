import { cookies } from 'next/headers';
import { SESSION_COOKIE, verifySessionToken } from './session';
import { findUserById } from './repo/users';
import type { User } from './types';

/** 服务端组件里读取当前登录用户（页面渲染用） */
export async function getCurrentUser(): Promise<User | null> {
  const store = await cookies();
  const payload = verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!payload) return null;
  return findUserById(payload.uid);
}
