import { notFound, redirect } from 'next/navigation';
import ItemForm from '@/components/ItemForm';
import { getCurrentUser } from '@/lib/auth-server';
import { getItemById } from '@/lib/repo/items';

export const dynamic = 'force-dynamic';

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/login?next=/items/${id}/edit`);

  const item = await getItemById(Number(id));
  if (!item) notFound();
  if (item.ownerId !== user.id) {
    return (
      <section className="section">
        <div className="container">
          <div className="empty">你没有权限修改这条信息（只能编辑自己发布的内容）。</div>
        </div>
      </section>
    );
  }

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 760 }}>
        <div className="section-head">
          <div>
            <h2>编辑信息</h2>
            <p className="sub">修改后，智能匹配结果会按新内容重新计算</p>
          </div>
        </div>
        <ItemForm mode="edit" item={item} />
      </div>
    </section>
  );
}
