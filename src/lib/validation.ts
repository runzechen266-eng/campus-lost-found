import { CATEGORIES } from './matching';

export type FieldErrors = Record<string, string>;

export type ValidationResult<T> =
  | { ok: true; value: T }
  | { ok: false; errors: FieldErrors };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const ITEM_KINDS = ['lost', 'found'] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

export const ITEM_STATUSES = ['open', 'claimed', 'returned', 'closed'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

export const KIND_LABEL: Record<string, string> = { lost: '寻物启事', found: '失物招领' };
export const STATUS_LABEL: Record<string, string> = {
  open: '进行中',
  claimed: '认领确认中',
  returned: '已归还',
  closed: '已结束',
};
export const CLAIM_STATUS_LABEL: Record<string, string> = {
  pending: '待审核',
  approved: '已通过',
  rejected: '已驳回',
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

export function validateRegister(body: Record<string, unknown>): ValidationResult<{
  email: string;
  nickname: string;
  password: string;
}> {
  const errors: FieldErrors = {};
  const email = text(body.email).toLowerCase();
  const nickname = text(body.nickname);
  const password = typeof body.password === 'string' ? body.password : '';

  if (!EMAIL_RE.test(email)) errors.email = '请输入有效的邮箱地址';
  else if (email.length > 80) errors.email = '邮箱过长';
  if (nickname.length < 1 || nickname.length > 20) errors.nickname = '昵称长度需为 1~20 个字符';
  if (password.length < 8 || password.length > 64) errors.password = '密码长度需为 8~64 位';
  else if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
    errors.password = '密码需同时包含字母和数字';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { email, nickname, password } };
}

export function validateLogin(body: Record<string, unknown>): ValidationResult<{
  email: string;
  password: string;
}> {
  const errors: FieldErrors = {};
  const email = text(body.email).toLowerCase();
  const password = typeof body.password === 'string' ? body.password : '';
  if (!email) errors.email = '请输入邮箱';
  if (!password) errors.password = '请输入密码';
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { email, password } };
}

export type ItemInput = {
  kind: ItemKind;
  category: string;
  title: string;
  description: string;
  location: string;
  happenedAt: Date;
  contact: string | null;
};

export function validateItem(body: Record<string, unknown>): ValidationResult<ItemInput> {
  const errors: FieldErrors = {};
  const kind = text(body.kind) as ItemKind;
  const category = text(body.category);
  const title = text(body.title);
  const description = text(body.description);
  const location = text(body.location);
  const contact = text(body.contact);
  const rawTime = text(body.happenedAt);

  if (!ITEM_KINDS.includes(kind)) errors.kind = '请选择信息类型';
  if (!CATEGORIES.includes(category as any)) errors.category = '请选择物品分类';
  if (title.length < 2 || title.length > 60) errors.title = '标题长度需为 2~60 个字符';
  if (description.length < 5 || description.length > 800) {
    errors.description = '描述长度需为 5~800 个字符';
  }
  if (location.length < 2 || location.length > 40) errors.location = '地点长度需为 2~40 个字符';
  if (contact.length > 60) errors.contact = '联系方式过长';

  const happenedAt = rawTime ? new Date(rawTime) : new Date(Number.NaN);
  if (Number.isNaN(happenedAt.getTime())) {
    errors.happenedAt = '请选择有效的时间';
  } else if (happenedAt.getTime() > Date.now() + 24 * 60 * 60 * 1000) {
    errors.happenedAt = '时间不能晚于当前时间';
  } else if (happenedAt.getFullYear() < 2000) {
    errors.happenedAt = '时间过于久远';
  }

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return {
    ok: true,
    value: {
      kind,
      category,
      title,
      description,
      location,
      happenedAt,
      contact: contact || null,
    },
  };
}

export function validateClaim(body: Record<string, unknown>): ValidationResult<{ message: string }> {
  const message = text(body.message);
  if (message.length < 5 || message.length > 300) {
    return { ok: false, errors: { message: '请用 5~300 字说明物品特征，便于失主确认' } };
  }
  return { ok: true, value: { message } };
}
