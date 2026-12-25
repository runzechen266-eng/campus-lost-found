import { describe, expect, it } from 'vitest';
import {
  bigrams,
  diceCoefficient,
  normalizeText,
  pickTopMatches,
  scorePair,
} from '@/lib/matching';

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3600_000).toISOString();

describe('文本归一化与相似度', () => {
  it('normalizeText 会去掉空格与中文标点，并把全角转半角', () => {
    expect(normalizeText('  ＡｉｒＰｏｄｓ，黑色！ ')).toBe('airpods黑色');
    expect(bigrams('abc').size).toBe(2);
  });

  it('完全相同的文本相似度为 1，完全不同为 0', () => {
    expect(diceCoefficient('图书馆三楼捡到耳机', '图书馆三楼捡到耳机')).toBe(1);
    expect(diceCoefficient('图书馆三楼', '食堂二楼')).toBe(0);
  });

  it('相似文本的 Dice 系数介于 0 和 1 之间，且高于不相关文本', () => {
    const similar = diceCoefficient('图书馆三楼捡到黑色耳机', '图书馆三楼丢了一个黑色耳机');
    const unrelated = diceCoefficient('图书馆三楼捡到黑色耳机', '食堂二楼捡到饭卡');
    expect(similar).toBeGreaterThan(0.5);
    expect(similar).toBeGreaterThan(unrelated);
  });
});

describe('智能匹配打分 scorePair', () => {
  const lost = {
    kind: 'lost',
    category: '电子产品',
    title: '丢失一只黑色无线耳机',
    description: '在图书馆三楼自习区丢失，AirPods 充电盒有划痕。',
    location: '图书馆三楼',
    happenedAt: hoursAgo(3),
  };

  const foundClose = {
    kind: 'found',
    category: '电子产品',
    title: '图书馆捡到一只黑色无线耳机',
    description: '图书馆三楼自习区捡到 AirPods，充电盒有划痕。',
    location: '图书馆三楼',
    happenedAt: hoursAgo(2),
  };

  const foundFar = {
    kind: 'found',
    category: '证件卡片',
    title: '操场捡到校园卡',
    description: '在操场看台捡到一张学生卡，姓陈。',
    location: '操场看台',
    happenedAt: hoursAgo(24 * 20),
  };

  it('同类信息（都是丢失）不参与匹配，得分为 0', () => {
    const result = scorePair(lost, { ...foundClose, kind: 'lost' });
    expect(result.score).toBe(0);
    expect(result.reasons).toHaveLength(0);
  });

  it('内容、分类、地点都接近的候选得分明显高于无关候选', () => {
    const good = scorePair(lost, foundClose);
    const bad = scorePair(lost, foundFar);
    expect(good.score).toBeGreaterThan(0.75);
    expect(bad.score).toBeLessThan(0.35);
    expect(good.score).toBeGreaterThan(bad.score);
    expect(good.reasons.join(' ')).toContain('电子产品');
  });

  it('时间越接近，时间分项越高（其余条件相同）', () => {
    const near = scorePair(lost, { ...foundClose, happenedAt: hoursAgo(1) });
    const far = scorePair(lost, { ...foundClose, happenedAt: hoursAgo(24 * 10) });
    expect(near.detail.time).toBeGreaterThan(far.detail.time);
    expect(near.score).toBeGreaterThan(far.score);
  });

  it('pickTopMatches 会过滤掉低分与同类型候选，并按分数从高到低返回', () => {
    const pool = [
      { ...foundClose, id: 2 },
      { ...foundFar, id: 3 },
      { ...foundClose, id: 4, happenedAt: hoursAgo(10), title: '捡到耳机' },
      { ...lost, id: 5 },
    ];
    const top = pickTopMatches(lost, pool, 5);
    expect(top.map((row) => row.id)).toEqual([2, 4]);
    expect(top[0].match.score).toBeGreaterThanOrEqual(top[1].match.score);
  });
});
