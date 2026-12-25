import { redirect } from 'next/navigation';
import ItemForm from '@/components/ItemForm';
import { getCurrentUser } from '@/lib/auth-server';

export const dynamic = 'force-dynamic';

export default async function PublishPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login?next=/publish');

  return (
    <section className="section">
      <div className="container" style={{ maxWidth: 760 }}>
        <div className="section-head">
          <div>
            <h2>发布信息</h2>
            <p className="sub">信息越具体，越容易被对方找到；发布后系统会自动做一次智能匹配</p>
          </div>
        </div>
        <ItemForm mode="create" />
      </div>
    </section>
  );
}
