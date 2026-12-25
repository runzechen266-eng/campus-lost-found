/**
 * 亮点功能：失物/招领的智能匹配打分（纯函数，方便单元测试）
 *
 * 中文没有空格分词，这里用「字符二元组 Dice 系数」做语义近似：
 *   - 描述越像，分数越高
 *   - 分类一致、地点相近、时间接近分别加权
 * 最终得分 = 文本 0.55 + 分类 0.20 + 地点 0.15 + 时间 0.10
 */

export const CATEGORIES = [
  '证件卡片',
  '电子产品',
  '书籍资料',
  '钥匙',
  '衣物饰品',
  '运动器材',
  '其他',
] as const;

export type Category = (typeof CATEGORIES)[number];

export function normalizeText(input: string): string {
  return (input || '')
    .toLowerCase()
    // 全角转半角，避免"ＡｉｒＰｏｄｓ"匹配不上"airpods"
    .replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0))
    .replace(/[\s\u3000]+/g, '')
    .replace(/[，。！？、；：""''（）()【】\[\]{}<>《》.,!?;:"'`~@#$%^&*_+=|\\/-]/g, '');
}

export function bigrams(text: string): Set<string> {
  const normalized = normalizeText(text);
  const set = new Set<string>();
  if (normalized.length === 0) return set;
  if (normalized.length === 1) {
    set.add(normalized);
    return set;
  }
  for (let i = 0; i < normalized.length - 1; i += 1) {
    set.add(normalized.slice(i, i + 2));
  }
  return set;
}

/** Dice 系数：2|A∩B| / (|A|+|B|)，取值 0~1 */
export function diceCoefficient(a: string, b: string): number {
  const setA = bigrams(a);
  const setB = bigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let overlap = 0;
  for (const token of setA) {
    if (setB.has(token)) overlap += 1;
  }
  return (2 * overlap) / (setA.size + setB.size);
}

export type MatchInput = {
  kind: string;
  category: string;
  title: string;
  description: string;
  location: string;
  happenedAt: Date | string;
};

export type MatchScore = {
  score: number;
  reasons: string[];
  detail: {
    text: number;
    category: number;
    location: number;
    time: number;
  };
};

const HOUR = 1000 * 60 * 60;

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

export function scorePair(target: MatchInput, candidate: MatchInput): MatchScore {
  // 只有"丢失"和"拾获"之间才存在匹配意义
  if (target.kind === candidate.kind) {
    return { score: 0, reasons: [], detail: { text: 0, category: 0, location: 0, time: 0 } };
  }

  const textScore = diceCoefficient(
    `${target.title}${target.description}`,
    `${candidate.title}${candidate.description}`,
  );
  const categoryScore = target.category === candidate.category ? 1 : 0;
  const locationScore = diceCoefficient(target.location, candidate.location);

  const hours = Math.abs(toDate(target.happenedAt).getTime() - toDate(candidate.happenedAt).getTime()) / HOUR;
  const timeScore = Math.exp(-hours / 72);

  const score =
    textScore * 0.55 + categoryScore * 0.2 + locationScore * 0.15 + timeScore * 0.1;

  const reasons: string[] = [];
  if (textScore >= 0.35) reasons.push(`描述相似度 ${Math.round(textScore * 100)}%`);
  if (categoryScore > 0) reasons.push(`同属「${target.category}」`);
  if (locationScore >= 0.5) reasons.push(`地点相近：${candidate.location}`);
  if (hours <= 48) reasons.push(`时间相差 ${Math.max(1, Math.round(hours))} 小时`);
  if (reasons.length === 0) reasons.push('仅有轻微相似');

  return {
    score: Math.round(score * 1000) / 1000,
    reasons,
    detail: {
      text: Math.round(textScore * 1000) / 1000,
      category: categoryScore,
      location: Math.round(locationScore * 1000) / 1000,
      time: Math.round(timeScore * 1000) / 1000,
    },
  };
}

export const MATCH_THRESHOLD = 0.9;

/** 从候选池中挑出得分最高且超过阈值的若干条 */
export function pickTopMatches<T extends MatchInput & { id: number }>(
  target: MatchInput,
  pool: T[],
  limit = 5,
): Array<T & { match: MatchScore }> {
  return pool
    .filter((candidate) => candidate.kind !== target.kind)
    .map((candidate) => ({ ...candidate, match: scorePair(target, candidate) }))
    .filter((row) => row.match.score >= MATCH_THRESHOLD)
    .sort((a, b) => b.match.score - a.match.score)
    .slice(0, limit);
}
