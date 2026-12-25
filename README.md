# 拾光 · 校园失物招领

> 综合实训「全栈上线与 CI/CD」作品：一个真实可用、真部署、真流水线的校园失物招领平台。

| 项目 | 内容 |
| --- | --- |
| 线上地址（HTTPS） | https://campus-lost-found-qj2u.netlify.app |
| 健康检查 | https://campus-lost-found-qj2u.netlify.app/api/health |
| 代码仓库 | https://github.com/runzechen266-eng/campus-lost-found |
| 作者 | 陈润泽 · 25 软件工程 B 班 · 25551119056 |
| 技术栈 | Next.js 15（App Router）+ React 19 + TypeScript + PostgreSQL |
| 部署 | Netlify（构建流水线）+ GitHub Actions（质量门禁） |
| 数据库 | Supabase PostgreSQL 17（线上）/ PGlite（本地零依赖） |

## 1. 产品是什么

校园里丢了东西，通常靠微信群刷屏、表白墙转发，信息碎、翻不到、对不上。拾光把一个学校内的失物信息收敛到一个平台：

- 丢东西的人发「寻物启事」，捡到东西的人发「失物招领」；
- 失主在校内提交认领申请，写明特征与证据，发布者审核通过后线下交接、确认归还；
- 平台按文本相似度、分类、地点、时间四个维度自动给失主推荐「最可能是你的那件东西」。

完整业务闭环：**注册登录 → 发布信息 → 浏览检索 → 认领申请 → 审核通过 → 确认归还 → 归档**。

### 核心功能（4 个，超过任务书要求的 3 个）

1. **账号体系**：注册 / 登录 / 退出。密码 bcrypt 哈希存储，会话用 HMAC 签名的 HttpOnly Cookie，服务端每次请求验签。
2. **信息发布与管理**：发布寻物启事或失物招领，支持编辑、删除、按类型 / 分类 / 关键词 / 状态检索。发布者只能改自己的信息。
3. **认领申请与审核流转**：非发布者对「招领中」的信息提交认领，发布者审核通过或拒绝；同一物品一旦有申请通过，其余待审申请在同一事务内自动置为「已拒绝」；确认归还后物品状态变为「已归还」，已认领 / 已归还的信息禁止删除。
4. **智能匹配（亮点功能）**：`src/lib/matching.ts` 是一个纯函数评分器——字符 bigram 的 Dice 相似度（权重 0.55）+ 分类一致（0.20）+ 地点相似（0.15）+ 时间衰减 `exp(-Δt/72h)`（0.10），阈值 0.30，输出 Top 5 候选人选并给出中文理由（例如「标题描述高度相似」「同属电子设备」「同在图书馆」「发布时间相差 3 小时内」）。做成纯函数而不是调用大模型 API，是为了可离线、可单测、无外部依赖与超时风险，7 条单元测试直接覆盖。

### 工程化与安全

- **统一错误处理**：`withApi` 高阶函数包裹所有接口，业务异常转 4xx JSON，未捕获异常统一 500 JSON 并写结构化日志；前端有 `error.tsx`、`global-error.tsx`、`not-found.tsx` 三个错误页。
- **输入校验**：服务端字段级校验（长度、枚举、URL 形状、手机号 / 学号格式），不信任任何前端输入。
- **限流**：登录 / 注册接口内存限流 10 次 / 分钟 / IP。
- **密钥管理**：仓库内只有 `.env.example` 占位符，真实 `DATABASE_URL`、`SESSION_SECRET` 只存在于部署平台的 Environment Variables 与本机 `.env`（`.env` 已在 `.gitignore` 中）。
- **可观测**：`/api/health` 返回服务状态、数据库连通性、版本与时间戳，可直接接入探活。

## 2. 目录结构

```
campus-lost-found/
├── .github/workflows/ci.yml      # CI：安装依赖 → lint → 类型检查 → 测试 → 构建
├── spec.md                       # 需求规格说明书（10 条验收标准 + T1–T10 任务表）
├── AI_LOG.md                     # 与 AI 协作的 7 轮迭代记录（含 3 次真实翻车与复盘）
├── scripts/
│   ├── seed.ts                   # 种子数据（支持 -- --reset 重建）
│   └── smoke.ts                  # 线上冒烟脚本（6 项检查）
├── src/
│   ├── app/
│   │   ├── api/                  # 9 个接口路由（见下表）
│   │   ├── items/[id]/           # 详情页 / 编辑页
│   │   ├── items/page.tsx        # 列表与筛选
│   │   ├── publish/page.tsx      # 发布
│   │   ├── login|register|me/    # 账号相关页面
│   │   ├── error.tsx / global-error.tsx / not-found.tsx
│   │   └── layout.tsx / page.tsx / globals.css
│   ├── components/               # 5 个客户端组件（表单、卡片、认领、发布者面板）
│   └── lib/
│       ├── db.ts                 # 数据层：SCHEMA_SQL + query/queryOne/withTransaction/ping
│       ├── matching.ts           # 亮点：匹配评分纯函数
│       ├── session.ts / password.ts / auth-server.ts
│       ├── http.ts / errors.ts / validation.ts / rate-limit.ts
│       └── repo/                 # users / items / claims 三个仓储模块
└── tests/                        # vitest：24 条用例（单元 7 + 接口 17）
```

## 3. 接口一览

| 方法 | 路径 | 说明 | 鉴权 |
| --- | --- | --- | --- |
| GET | `/api/health` | 健康检查（含数据库 ping） | 否 |
| POST | `/api/auth/register` | 注册并自动登录 | 否 |
| POST | `/api/auth/login` | 登录 | 否 |
| POST | `/api/auth/logout` | 退出并清除 Cookie | 是 |
| GET | `/api/items` | 列表（支持 `kind` / `category` / `q` / `status` / 分页） | 否 |
| POST | `/api/items` | 发布信息 | 是 |
| GET | `/api/items/[id]` | 详情 | 否 |
| PATCH | `/api/items/[id]` | 编辑（仅发布者） | 是 |
| DELETE | `/api/items/[id]` | 删除（仅发布者，且未认领 / 未归还） | 是 |
| GET | `/api/items/[id]/match` | 智能匹配推荐 Top 5 | 是 |
| GET | `/api/items/[id]/claims` | 该信息的认领申请列表 | 是（发布者） |
| POST | `/api/items/[id]/claims` | 提交认领申请 | 是 |
| POST | `/api/items/[id]/return` | 确认归还 | 是（发布者） |
| PATCH | `/api/claims/[id]` | 审核认领（通过 / 拒绝） | 是（发布者） |

## 4. 本地运行

```bash
# 需要 Node.js 20+（推荐 22）
npm install
cp .env.example .env          # Windows: copy .env.example .env
npm run seed                  # 写入种子数据（本地默认使用 PGlite，无需装数据库）
npm run dev                   # http://localhost:3000
```

不配置 `DATABASE_URL` 时，数据层自动降级为内置 PGlite 文件库（`./data/pgdata`），**零外部依赖即可跑通全流程**；配置了 `DATABASE_URL` 则连接真实 PostgreSQL。

### 演示账号

| 邮箱 | 密码 | 角色 |
| --- | --- | --- |
| demo@campus.edu | Demo12345 | 陈润泽（有发布、有待审申请） |
| lisi@campus.edu | Demo12345 | 李思 |
| wangwu@campus.edu | Demo12345 | 王梧 |

种子数据含 3 个账号、12 条失物/招领信息、1 条待审认领、1 条已归还记录。

## 5. 环境变量

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `DATABASE_URL` | 线上必填 | PostgreSQL 连接串；本地留空则用 PGlite |
| `SESSION_SECRET` | 线上必填 | ≥32 位随机串，用于 Cookie 签名 |
| `DATABASE_PATH` | 否 | 本地 PGlite 数据目录，默认 `./data/pgdata` |
| `NEXT_PUBLIC_SITE_NAME` | 否 | 站点展示名 |

> 生成密钥：`node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`
> 仓库内不出现任何真实密钥；README、代码、前端 bundle 中均无明文凭据。

## 6. 测试与质量门禁

```bash
npm run lint        # ESLint（next/core-web-vitals + typescript）
npm run typecheck   # tsc --noEmit
npm run test        # vitest：24 条用例全部通过
npm run build       # 生产构建，17 条路由
npm run ci          # 上面四步串起来，等价于 CI 的本地版
npm run smoke -- https://campus-lost-found-qj2u.netlify.app   # 线上冒烟
```

- 单元测试（7 条）：匹配算法完全一致 / 完全不一致 / 阈值边界 / 分类加权 / 地点加权 / 时间衰减 / 排序稳定性。
- 接口测试（17 条）：注册参数校验、重复邮箱、登录成功与失败、Cookie 签发、未登录访问受保护接口、发布校验、越权编辑删除、认领自己发布的信息被拒、重复认领被拒、审核通过后其余申请自动拒绝、确认归还后状态流转、删除已认领信息返回 409、健康检查连通性。

## 7. CI/CD

**CI（GitHub Actions）** —— `.github/workflows/ci.yml`，触发条件：push 到 `main` 与任意 PR。

```
checkout → setup-node 22（cache: npm）→ npm ci → lint → typecheck → test → build
```

任一环节失败即红色失败，阻断合并与后续部署，PR 上会直接显示红叉。

**CD（Netlify 构建流水线）** —— 站点与 GitHub `main` 分支直连，Netlify 拉取代码后执行 `npm run ci` 作为构建命令（即 lint + 类型检查 + 测试 + 构建一起跑），四项全绿才产出发布版本；失败则保持上一次线上版本不变，天然具备「失败不放大」的发布闸门。发布产物不可变、可随时回滚到任意历史版本（Netlify Deploys → 选中旧版本 → Publish deploy）。

流水线实测记录（成功 / 失败 / 回滚）见实训报告第 5 章与 `AI_LOG.md` 第 7 轮。

## 8. 部署步骤（可复现）

1. 建库：在 Supabase 新建 Project，用 `npm run seed -- --reset` 配合生产 `DATABASE_URL` 灌入种子数据。**注意**：Supabase 直连地址仅提供 IPv6，Serverless 平台（AWS Lambda）无 IPv6 出口会导致连接挂起，因此线上必须使用 Supavisor 连接池地址（本项目为 `aws-1-eu-west-1.pooler.supabase.com:5432`，用户名形如 `postgres.<project-ref>`）。
2. 建站：Netlify → Import from Git → 选择本仓库，构建命令填 `npm run ci`，发布目录 `.next`。
3. 配密钥：在 Site configuration → Environment variables 添加 `DATABASE_URL`、`SESSION_SECRET`（scope 勾选 builds + functions + runtime）。
4. 触发生成：Deploys → Trigger deploy，等待 `Published`。
5. 验证：访问 `/api/health`（应返回 `{"ok":true,"db":"up"}`），再跑 `npm run smoke -- <线上地址>`。

## 9. 故障排查与回滚

| 现象 | 定位方式 | 处理 |
| --- | --- | --- |
| 首页 500 | Netlify → Deploys → Functions 日志，或本地 `npm run start` 复现 | 多为数据库连接失败：确认 `DATABASE_URL` 走 IPv4 连接池地址 |
| 构建失败 | Actions 日志 / Netlify Deploy log | 流水线在 lint / test / build 阶段即阻断，线上仍是上一个正常版本 |
| 数据异常 | `/api/health` + Supabase SQL Editor 查表 | `npm run seed -- --reset` 幂等重建 |
| 需要回滚 | Netlify → Deploys 列表 | 选历史成功版本 → Publish deploy，秒级恢复 |

## 10. 与任务书对照

| 要求 | 落点 |
| --- | --- |
| ≥3 个核心功能形成闭环 | 发布 → 浏览 → 认领 → 审核 → 归还 → 归档（4 个核心功能） |
| ≥1 个亮点功能 | 智能匹配推荐（纯函数、可解释、可单测） |
| 前端 + 后端接口 + 持久化存储 | Next.js 页面 / 9 个 API 路由 / PostgreSQL（线上）与 PGlite（本地） |
| spec.md ≥6 个可验证小任务 | `spec.md` 含 10 条验收标准 + T1–T10 |
| AI_LOG.md ≥3 轮迭代 + 翻车证据 | `AI_LOG.md` 记录 7 轮，含 3 次被测试 / 构建捕获的真实缺陷 |
| ≥3 条自动化测试接入 CI | 24 条 vitest 用例，`ci.yml` 中强制通过 |
| 公网部署 + /health + 演示账号 | Netlify HTTPS 站点 + `/api/health` + 3 个演示账号 |
| 失败阻断与回滚 | Netlify 构建命令即全套质量门禁；Deploys 可一键回滚 |
| 统一错误处理 / 404 / 500 / 校验 / 日志 | `withApi`、三个错误页、`validation.ts`、结构化日志、限流 |
