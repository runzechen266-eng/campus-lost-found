export type User = {
  id: number;
  email: string;
  nickname: string;
  createdAt: string;
};

export type UserWithSecret = User & { passwordHash: string };

export type Item = {
  id: number;
  ownerId: number;
  ownerNickname?: string;
  kind: 'lost' | 'found';
  category: string;
  title: string;
  description: string;
  location: string;
  happenedAt: string;
  contact: string | null;
  status: 'open' | 'claimed' | 'returned' | 'closed';
  createdAt: string;
  updatedAt: string;
};

export type Claim = {
  id: number;
  itemId: number;
  claimantId: number;
  claimantNickname?: string;
  message: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  decidedAt: string | null;
};

export type ItemFilter = {
  keyword?: string;
  kind?: string;
  category?: string;
  status?: string;
  page?: number;
  pageSize?: number;
};

export function iso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return new Date(value as number).toISOString();
}
