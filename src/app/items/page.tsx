import Link from 'next/link';
import ItemCard from '@/components/ItemCard';
import { listItems } from '@/lib/repo/items';
import { CATEGORIES } from '@/lib/matching';
import { ITEM_STATUSES, STATUS_LABEL } from '@/lib/validation';

export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

function pick(params: Record<string, string | string[] | undefined>, key: string): string {
  const value = params[key];
  return typeof value === 'string' ? value : '';
}

export default async function ItemsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const keyword = pick(params, 'keyword');
  const kind = pick(params, 'kind');
  const category = pick(params, 'category');
  const status = pick(params, 'status');
  const page = Number(pick(params, 'page') || 1);

  const result = await listItems({ keyword, kind, category, status, page, pageSize: 9 });

  const buildHref = (targetPage: number) => {
    const query = new URLSearchParams();
    if (keyword) query.set('keyword', keyword);
    if (kind) query.set('kind', kind);
    if (category) query.set('category', category);
    if (status) query.set('status', status);
    query.set('page', String(targetPage));
    return `/items?${query.toString()}`;
  };

  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <div>
            <h2>全部信息</h2>
            <p className="sub">
              共 {result.total} 条
              {keyword ? `，关键词「${keyword}」` : ''}
              {category ? `，分类「${category}」` : ''}
            </p>
          </div>
          <Link href="/publish" className="btn btn-primary btn-sm">
            + 发布信息
          </Link>
        </div>

        <form className="filter-bar" action="/items" method="get">
          <input type="search" name="keyword" defaultValue={keyword} placeholder="搜索名称 / 描述 / 地点" />
          <select name="kind" defaultValue={kind} aria-label="类型">
            <option value="">全部类型</option>
            <option value="lost">寻物启事</option>
            <option value="found">失物招领</option>
          </select>
          <select name="category" defaultValue={category} aria-label="分类">
            <option value="">全部分类</option>
            {CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select name="status" defaultValue={status} aria-label="状态">
            <option value="">进行中（默认）</option>
            {ITEM_STATUSES.map((item) => (
              <option key={item} value={item}>
                {STATUS_LABEL[item]}
              </option>
            ))}
          </select>
          <button className="btn btn-primary" type="submit">
            筛选
          </button>
          <Link href="/items" className="btn btn-ghost">
            重置
          </Link>
        </form>

        <div style={{ height: 18 }} />

        {result.items.length === 0 ? (
          <div className="empty">没有符合条件的信息，换个关键词或分类试试。</div>
        ) : (
          <div className="grid">
            {result.items.map((item) => (
              <ItemCard key={item.id} item={item} />
            ))}
          </div>
        )}

        {result.totalPages > 1 && (
          <div className="pagination">
            <Link href={buildHref(result.page - 1)} className={result.page <= 1 ? 'disabled' : ''}>
              上一页
            </Link>
            <span>
              第 {result.page} / {result.totalPages} 页
            </span>
            <Link
              href={buildHref(result.page + 1)}
              className={result.page >= result.totalPages ? 'disabled' : ''}
            >
              下一页
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
