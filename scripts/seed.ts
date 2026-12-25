/**
 * 种子数据：让线上站点一打开就是"有人用过"的状态，方便演示与验收。
 * 用法：
 *   npm run seed                 # 库为空时写入（幂等）
 *   npm run seed -- --reset      # 先清空业务数据再写入
 */
import { truncateAll } from '../src/lib/db';
import { createUser, findUserByEmail } from '../src/lib/repo/users';
import { createItem } from '../src/lib/repo/items';
import { createClaim, decideClaim, markReturned } from '../src/lib/repo/claims';
import { hashPassword } from '../src/lib/password';

const PASSWORD = 'Demo12345';

const users = [
  { email: 'demo@campus.edu', nickname: '陈润泽', password: PASSWORD },
  { email: 'lisi@campus.edu', nickname: '李思', password: PASSWORD },
  { email: 'wangwu@campus.edu', nickname: '王梧', password: PASSWORD },
];

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000);

type SeedItem = {
  owner: string;
  kind: 'lost' | 'found';
  category: string;
  title: string;
  description: string;
  location: string;
  happenedAt: Date;
  contact: string;
};

const items: SeedItem[] = [
  {
    owner: 'lisi@campus.edu',
    kind: 'found',
    category: '电子产品',
    title: '图书馆三楼捡到一只黑色无线耳机',
    description:
      '在图书馆三楼靠窗自习区捡到一只黑色无线耳机（AirPods），充电盒侧面有一道明显划痕，盒内还有一张小熊贴纸。已交给图书馆一楼服务台代管，请描述贴纸细节核对。',
    location: '图书馆三楼自习区',
    happenedAt: hoursAgo(5),
    contact: '微信 lisi_find',
  },
  {
    owner: 'demo@campus.edu',
    kind: 'lost',
    category: '电子产品',
    title: '丢失一只黑色无线耳机（AirPods）',
    description:
      '今天下午在图书馆三楼自习时把耳机放在桌上，走的时候忘了拿。充电盒是黑色的，侧面有一道划痕，里面贴了一个小熊贴纸，非常重要，麻烦捡到的同学联系我。',
    location: '图书馆三楼',
    happenedAt: hoursAgo(4),
    contact: '微信 crz_2025',
  },
  {
    owner: 'wangwu@campus.edu',
    kind: 'found',
    category: '证件卡片',
    title: '食堂二楼捡到校园卡一张',
    description:
      '在第一食堂二楼打饭窗口旁的地上捡到一张校园卡，卡面姓"陈"，学号尾号 056，已放在食堂二楼收餐处，失主可凭学号后四位领取。',
    location: '第一食堂二楼',
    happenedAt: hoursAgo(26),
    contact: '食堂二楼收餐处',
  },
  {
    owner: 'lisi@campus.edu',
    kind: 'lost',
    category: '钥匙',
    title: '丢了一串宿舍钥匙（带蓝色挂绳）',
    description:
      '一串宿舍钥匙，三把钥匙加一个蓝色挂绳，挂绳上有一个小黄鸭扣。可能掉在从 6 栋宿舍到教学楼的路上，或者体育馆门口。捡到请联系，必有酬谢。',
    location: '6 栋宿舍 — 教学楼沿路',
    happenedAt: hoursAgo(52),
    contact: '电话 138****6621',
  },
  {
    owner: 'demo@campus.edu',
    kind: 'found',
    category: '书籍资料',
    title: '实验楼 A305 捡到《数据结构》教材',
    description:
      '在实验楼 A305 机房捡到一本《数据结构（C 语言版）》，扉页写着"25 软工 B 班"，书里夹着几张手写笔记。放在 A305 讲台抽屉里了。',
    location: '实验楼 A305',
    happenedAt: hoursAgo(30),
    contact: '微信 crz_2025',
  },
  {
    owner: 'wangwu@campus.edu',
    kind: 'lost',
    category: '运动器材',
    title: '操场丢了一个黑色篮球',
    description:
      '周三傍晚在篮球场打球，走的时候忘记拿走，黑色斯伯丁篮球，上面用白色记号笔写了"W5"。如果有人看到麻烦告知，谢谢！',
    location: '东区篮球场',
    happenedAt: hoursAgo(80),
    contact: '微信 wangwu_5',
  },
  {
    owner: 'lisi@campus.edu',
    kind: 'found',
    category: '衣物饰品',
    title: '教学楼 B 座捡到灰色卫衣',
    description:
      '教学楼 B 座 302 教室最后一排捡到一件灰色连帽卫衣，口袋里有校园卡套（空的）。已挂在 B 座一楼值班室，失主可去认领。',
    location: '教学楼 B 座 302',
    happenedAt: hoursAgo(9),
    contact: 'B 座一楼值班室',
  },
  {
    owner: 'demo@campus.edu',
    kind: 'found',
    category: '其他',
    title: '校门口共享单车上捡到一把雨伞',
    description:
      '南门共享单车车筐里捡到一把深蓝色长柄雨伞，伞柄上缠着一圈白色胶带。已带到 6 栋宿管阿姨处。',
    location: '南门共享单车停放点',
    happenedAt: hoursAgo(70),
    contact: '6 栋宿管处',
  },
  {
    owner: 'wangwu@campus.edu',
    kind: 'found',
    category: '电子产品',
    title: '体育馆更衣室捡到运动手环',
    description: '体育馆一楼更衣室长椅上捡到一只黑色运动手环，屏幕有几道划痕，电量约 40%。',
    location: '体育馆一楼更衣室',
    happenedAt: hoursAgo(120),
    contact: '微信 wangwu_5',
  },
  {
    owner: 'lisi@campus.edu',
    kind: 'lost',
    category: '证件卡片',
    title: '身份证丢失，急！',
    description: '身份证丢失，姓李，可能落在教学楼 A 座或者图书馆自助借还机附近，近期要办助学贷款，非常着急。',
    location: '教学楼 A 座 / 图书馆',
    happenedAt: hoursAgo(150),
    contact: '电话 139****3308',
  },
  {
    owner: 'demo@campus.edu',
    kind: 'lost',
    category: '书籍资料',
    title: '丢了一本《神经网络与深度学习》',
    description: '《神经网络与深度学习：案例与实践（第二版）》，封面贴了黄色便签，可能在实验楼 A305 或图书馆四楼。',
    location: '实验楼 A305 / 图书馆四楼',
    happenedAt: hoursAgo(200),
    contact: '微信 crz_2025',
  },
  {
    owner: 'wangwu@campus.edu',
    kind: 'found',
    category: '钥匙',
    title: '图书馆门口捡到一串钥匙',
    description: '图书馆正门台阶上捡到一串钥匙，四把钥匙，带一个蓝色挂绳和小黄鸭扣，已交图书馆一楼服务台。',
    location: '图书馆正门',
    happenedAt: hoursAgo(49),
    contact: '图书馆一楼服务台',
  },
];

async function main() {
  const reset = process.argv.includes('--reset');
  if (reset) {
    await truncateAll();
    console.log('已清空原有业务数据');
  }

  const userMap = new Map<string, number>();
  for (const user of users) {
    const existing = await findUserByEmail(user.email);
    if (existing) {
      userMap.set(user.email, existing.id);
      console.log(`已存在用户：${user.email}`);
      continue;
    }
    const created = await createUser({
      email: user.email,
      nickname: user.nickname,
      passwordHash: await hashPassword(user.password),
    });
    userMap.set(user.email, created.id);
    console.log(`创建用户：${created.nickname} <${created.email}>`);
  }

  const createdItems: Array<{ id: number; title: string; ownerEmail: string; kind: string }> = [];
  for (const item of items) {
    const ownerId = userMap.get(item.owner);
    if (!ownerId) continue;
    const created = await createItem(ownerId, {
      kind: item.kind,
      category: item.category,
      title: item.title,
      description: item.description,
      location: item.location,
      happenedAt: item.happenedAt,
      contact: item.contact,
    });
    createdItems.push({ id: created.id, title: created.title, ownerEmail: item.owner, kind: item.kind });
  }
  console.log(`写入信息 ${createdItems.length} 条`);

  // 造一条"待审核"的认领申请（演示发布者审核流程）
  const earphone = createdItems.find((row) => row.title.includes('黑色无线耳机') && row.kind === 'found');
  if (earphone) {
    const claimantId = userMap.get('demo@campus.edu')!;
    try {
      await createClaim(earphone.id, claimantId, '耳机是我的，充电盒内侧贴了一个小熊贴纸，侧面划痕在左下角，可以当面核对。');
      console.log('已生成 1 条待审核的认领申请');
    } catch (err) {
      console.log('跳过认领申请：', err instanceof Error ? err.message : err);
    }
  }

  // 造一条完整闭环：认领通过 → 已归还（钥匙）
  const key = createdItems.find((row) => row.title.includes('图书馆门口捡到一串钥匙'));
  if (key) {
    const claimantId = userMap.get('lisi@campus.edu')!;
    try {
      const claim = await createClaim(key.id, claimantId, '这串钥匙是我掉的，蓝色挂绳上有个小黄鸭扣，第四把钥匙是宿舍门钥匙。');
      await decideClaim(claim.id, userMap.get('wangwu@campus.edu')!, 'approve');
      await markReturned(key.id, userMap.get('wangwu@campus.edu')!);
      console.log('已生成 1 条"已归还"闭环记录');
    } catch (err) {
      console.log('跳过归还闭环：', err instanceof Error ? err.message : err);
    }
  }

  console.log('\n演示账号（密码统一为 %s）：', PASSWORD);
  for (const user of users) {
    console.log(`  ${user.email}  ${user.nickname}`);
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('种子数据写入失败：', err);
    process.exit(1);
  });
