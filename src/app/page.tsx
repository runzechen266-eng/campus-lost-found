import Link from 'next/link';
import ItemCard from '@/components/ItemCard';
import { listItems, itemStats } from '@/lib/repo/items';
import { CATEGORIES } from '@/lib/matching';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const [latest, stats] = await Promise.all([
    listItems({ page: 1, pageSize: 6 }),
    itemStats(),
  ]);

  return (
    <>
      <section className="hero">
        <div className="container">
          <h1>
            丢了东西，先来<em>拾光</em>找一找
          </h1>
          <p className="slogan">
            校园里的寻物启事与失物招领集中在这里：发布只要 30 秒，系统会自动帮你匹配「可能是你的那一件」，认领全程留痕可追溯。
          </p>

          <form className="search" action="/items" method="get">
            <input
              type="search"
              name="keyword"
              placeholder="搜物品名称、特征或地点，例如：图书馆 耳机"
              aria-label="搜索失物招领信息"
            />
            <button className="btn btn-primary" type="submit">
              搜索
            </button>
          </form>

          <div className="stats">
            <div className="stat">
              <b>{stats.total}</b>
              <span>累计发布信息</span>
            </div>
            <div className="stat">
              <b>{stats.open}</b>
              <span>正在寻找 / 待认领</span>
            </div>
            <div className="stat">
              <b>{stats.returned}</b>
              <span>已成功归还</span>
            </div>
            <div className="stat">
              <b>{stats.lastWeek}</b>
              <span>近 7 天新增</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-head">
            <div>
              <h2>按分类找一找</h2>
              <p className="sub">证件、电子产品、书籍资料……先锁定类别，命中率更高</p>
            </div>
          </div>
          <div className="reasons" style={{ gap: 10 }}>
            {CATEGORIES.map((category) => (
              <Link
                key={category}
                href={`/items?category=${encodeURIComponent(category)}`}
                className="tag tag-cat"
                style={{ padding: '7px 14px', fontSize: 13 }}
              >
                {category}
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="section-head">
            <div>
              <h2>最新发布</h2>
              <p className="sub">刚刚有人发布了这些信息，也许正好和你有关</p>
            </div>
            <Link href="/items" className="link-more">
              查看全部 →
            </Link>
          </div>

          {latest.items.length === 0 ? (
            <div className="empty">
              还没有任何信息，来发布第一条吧。
              <div style={{ marginTop: 14 }}>
                <Link href="/publish" className="btn btn-primary btn-sm">
                  发布信息
                </Link>
              </div>
            </div>
          ) : (
            <div className="grid">
              {latest.items.map((item) => (
                <ItemCard key={item.id} item={item} />
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
