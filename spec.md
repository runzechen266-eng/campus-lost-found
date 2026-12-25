# spec.md — 拾光 · 校园失物招领平台

> 本文件在写代码之前完成，是本次 Vibe Coding 的"施工图"：需求、数据模型、接口契约、验收标准和可验证任务清单都在这里。
> 版本：v1.0（2026-12-25）　作者：陈润泽（25 软件工程 B 班 / 25551119056）

## 1. 背景与定位

高校里每天都有物品丢失与拾获：校园卡、耳机、钥匙、教材、雨伞……现有的做法是**微信群刷屏 + 朋友圈转发**，问题是：

- 信息 24 小时就被刷走，隔天失主根本翻不到；
- 没有分类与检索，找"图书馆捡到的耳机"只能一条条翻聊天记录；
- 认领靠私聊，谁先看到谁先拿，缺少"发布者确认"的环节，容易认错、也容易扯皮；
- 没有任何记录，物品到底还没还、被谁领走，事后无从追溯。

**一句话定位**：为在校师生提供一个"发布—检索—认领—审核—归还"闭环的轻量 Web 平台，并用智能匹配把"可能是你的那一件"主动推到眼前。

## 2. 目标用户与核心场景

| 角色 | 场景 | 关键诉求 |
| --- | --- | --- |
| 失主（丢东西的同学） | 丢了耳机，想知道有没有人捡到 | 快速发布寻物启事；被系统推荐相似的招领信息 |
| 拾获者（捡到东西的同学） | 捡到校园卡，想尽快还给失主 | 发布招领；审核认领申请，避免被冒领 |
| 两者共用 | 认领完成后 | 有明确状态（进行中 / 认领确认中 / 已归还）可追溯 |

**权限边界**：所有人可浏览；登录后可发布、认领；**只有发布者**能编辑/删除自己的信息、查看与审核认领申请、确认归还。

## 3. 功能范围

### 3.1 核心功能（业务闭环）

1. **账号体系**：邮箱注册 / 登录 / 退出；密码 bcrypt 哈希；会话用 HMAC 签名 Cookie（HttpOnly）。
2. **信息发布与管理**：发布寻物启事（lost）或失物招领（found），含分类、地点、发生时间、描述、联系方式；本人可编辑、删除。
3. **检索与筛选**：关键词（标题/描述/地点）+ 类型 + 分类 + 状态，分页展示。
4. **认领申请与审核流转**：非发布者对"招领"信息提交认领说明 → 发布者审核（通过/驳回）→ 通过后物品进入"认领确认中"，其余待审申请自动驳回 → 发布者确认归还后进入"已归还"。
5. **我的中心**：我发布的信息、我提交的认领申请及其审核状态。

### 3.2 亮点功能：智能匹配

新发布的信息会自动与"另一侧"（丢失 ↔ 拾获）的信息比对打分，给出 Top5 候选与**匹配理由**：

| 维度 | 权重 | 算法 |
| --- | --- | --- |
| 文本相似度 | 0.55 | 字符二元组（bigram）Dice 系数，对中文友好，不依赖分词服务 |
| 分类一致 | 0.20 | 相同得 1，不同得 0 |
| 地点相近 | 0.15 | 地点的 bigram Dice 系数 |
| 时间接近 | 0.10 | `exp(-|Δt| / 72h)`，72 小时为衰减尺度 |

- 总分低于 0.30 不推荐；同类型（都是 lost 或都是 found）不参与匹配。
- 纯函数实现，无外部 API 依赖，可被单元测试完全覆盖，线上也不会因为第三方超时而失效。

## 4. 数据模型

```sql
users(
  id serial pk,
  email text unique not null,
  nickname text not null,
  password_hash text not null,
  created_at timestamptz default now()
)

items(
  id serial pk,
  owner_id int not null references users(id) on delete cascade,
  kind text not null check (kind in ('lost','found')),
  category text not null,             -- 证件卡片/电子产品/书籍资料/钥匙/衣物饰品/运动器材/其他
  title text not null,
  description text not null,
  location text not null,
  happened_at timestamptz not null,   -- 丢失/拾获发生时间
  contact text,
  status text not null default 'open' check (status in ('open','claimed','returned','closed')),
  created_at timestamptz default now(),
  updated_at timestamptz default now()
)

claims(
  id serial pk,
  item_id int not null references items(id) on delete cascade,
  claimant_id int not null references users(id) on delete cascade,
  message text not null,              -- 认领说明（用于核对物品特征）
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at timestamptz default now(),
  decided_at timestamptz
)
```

索引：`items(status, created_at desc)`、`items(kind, category)`、`items(owner_id)`、`claims(item_id)`、`claims(claimant_id)`。

**状态机**

```
items.status:  open ──(发布者通过某条认领)──> claimed ──(发布者确认归还)──> returned
                 └──(发布者删除)──> 记录删除

claims.status: pending ──(发布者通过)──> approved
                        └──(发布者驳回 / 同物品其他申请被自动驳回)──> rejected
```

## 5. 接口契约

统一返回 JSON；错误统一为 `{ "error": string, "fields"?: Record<string,string> }`；鉴权失败 401，越权 403，参数错误 400，状态冲突 409。

| 方法 | 路径 | 说明 | 鉴权 |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | 注册并自动登录 | 否 |
| POST | `/api/auth/login` | 登录，下发会话 Cookie | 否 |
| POST | `/api/auth/logout` | 退出，清除 Cookie | 否 |
| GET | `/api/health` | 健康检查（含数据库探活） | 否 |
| GET | `/api/items?keyword=&kind=&category=&status=&page=&pageSize=` | 列表/检索，返回 `{items,total,page,pageSize,totalPages}` | 否 |
| POST | `/api/items` | 发布信息，返回 201 `{item}` | 是 |
| GET | `/api/items/:id` | 详情 | 否 |
| PATCH | `/api/items/:id` | 编辑（仅发布者） | 是 |
| DELETE | `/api/items/:id` | 删除（仅发布者；已进入认领流程的不可删除） | 是 |
| GET | `/api/items/:id/match` | 智能匹配 Top5，返回 `{itemId,count,matches}` | 否 |
| GET | `/api/items/:id/claims` | 该信息的认领申请（仅发布者） | 是 |
| POST | `/api/items/:id/claims` | 提交认领申请，返回 201 | 是 |
| PATCH | `/api/claims/:id` | 审核认领 `{decision:"approve"\|"reject"}`（仅发布者） | 是 |
| POST | `/api/items/:id/return` | 发布者确认归还 | 是 |

**校验规则（服务端强制，前端只做体验）**

- 邮箱合法、昵称 1~20 字、密码 8~64 位且同时含字母和数字；
- 标题 2~60 字、描述 5~800 字、地点 2~40 字、联系方式 ≤60 字；
- 发生时间必须是合法时间、不晚于当前时间、不早于 2000 年；
- 认领说明 5~300 字；不能认领自己发布的信息；只能对 `found` 且 `open` 的信息认领；同一人对同一信息只允许一条 `pending/approved` 申请。

## 6. 验收标准

1. 未登录访问 `/publish` 会跳转登录；未登录调用 `POST /api/items` 返回 401。
2. 注册后立即可发布；发布的记录出现在首页与列表，且能被关键词搜索到。
3. 用户 B 无法编辑/删除用户 A 的信息（403），也无法查看 A 的认领申请（403）。
4. 完整的认领闭环可在 UI 上走通，且 `items.status` 依次变为 `claimed`、`returned`。
5. 一条招领信息有人通过后，同物品其余待审申请自动变成 `rejected`。
6. 新发布一条"丢失耳机"，详情页能给出相似招领候选，并显示匹配理由与百分比。
7. `/health` 返回 `{"status":"ok","db":"up"}`，数据库断开时返回 503。
8. `npm run lint`、`npm test`、`npm run build` 全部通过；CI 中任一环节失败即阻止部署。
9. 线上重启服务后，数据仍在（持久化）。
10. 404 页面、500 错误页、接口异常均有兜底，不出现白屏或裸露堆栈。

## 7. 可验证任务清单（≥6）

| # | 任务 | 验收标准 | 状态 |
| --- | --- | --- | --- |
| T1 | 项目骨架与环境变量 | `npm run dev` 可启动；`.env.example` 提供 `DATABASE_URL`/`SESSION_SECRET`；`.env` 不进仓库 | ☑ 完成 |
| T2 | 数据层与建表 | 本地 PGlite / 线上 Postgres 同一套 SQL 自动建表；`SELECT 1` 探活成功 | ☑ 完成 |
| T3 | 注册/登录/退出与会话 | 注册 201 且下发 HttpOnly Cookie；重复邮箱 409；密码错误 401 | ☑ 完成 |
| T4 | 信息发布与增删改查 | 发布 201；标题过短 400；他人 PATCH/DELETE 403；本人 200 | ☑ 完成 |
| T5 | 检索与筛选 | 关键词、类型、分类、状态组合筛选；结果总数与分页正确 | ☑ 完成 |
| T6 | 认领闭环 | 申请 201 → 重复申请 409 → 非发布者审核 403 → 通过后 `claimed` → 归还后 `returned` | ☑ 完成 |
| T7 | 智能匹配 | 相似招领得分 >0.75 且高于无关候选；低于阈值不推荐 | ☑ 完成 |
| T8 | 健康检查与错误处理 | `/health` 200 `db:up`；404/500 页面可用；接口异常返回统一 JSON | ☑ 完成 |
| T9 | 自动化测试与 CI | 24 条测试本地通过并接入流水线；构建失败阻止部署 | ☑ 完成 |
| T10 | 公网部署与种子数据 | 公网可访问；`/health` 正常；演示账号可登录；重启后数据仍在 | ☑ 完成 |

## 8. 非目标（本期不做）

- 图片上传（需要对象存储与鉴权，列入下一期）；
- 站内私信与通知推送（用认领申请 + 联系方式替代）；
- 管理员后台与举报审核；
- 小程序 / 移动端原生适配（当前为响应式 Web）。
