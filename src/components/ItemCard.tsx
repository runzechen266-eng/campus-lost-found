import Link from 'next/link';
import type { Item } from '@/lib/types';
import { KIND_LABEL, STATUS_LABEL } from '@/lib/validation';
import { timeAgo } from '@/lib/format';

export default function ItemCard({ item }: { item: Item }) {
  return (
    <Link href={`/items/${item.id}`} className="card item-card">
      <div className="top">
        <span className={`tag tag-${item.kind}`}>{KIND_LABEL[item.kind]}</span>
        <span className="tag tag-cat">{item.category}</span>
        {item.status !== 'open' && (
          <span className={`tag tag-${item.status}`}>{STATUS_LABEL[item.status]}</span>
        )}
      </div>
      <h3>{item.title}</h3>
      <p className="desc">{item.description}</p>
      <div className="meta">
        <span>📍 {item.location}</span>
        <span>{timeAgo(item.createdAt)}</span>
      </div>
    </Link>
  );
}
