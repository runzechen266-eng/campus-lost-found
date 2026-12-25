# AI 协作日志（Vibe Coding 过程记录）

> 项目：拾光 · 校园失物招领（`campus-lost-found`）
> 记录人：陈润泽（25 软件工程 B 班，25551119056）
> 说明：本文件按「一轮对话 = 一轮迭代」组织，记录我给出的提示词（Prompt）、AI 的产出、我的人工判断与修改，以及被测试/构建真实捕获的翻车证据。所有报错均为本地或 CI 的真实输出。

---

## 第 0 轮：选题与需求收敛

**我的提示词**

> 我要做一个"校园服务"方向的 Web 产品，用于综合实训。候选：①二手交易 ②失物招领 ③自习室座位预约。要求：3 个以上核心功能能形成业务闭环，有 1 个亮点功能，能在一个下午做出来并且能演示，不要那种"只有 CRUD 列表"的空壳。你帮我评估一下选哪个，并给出闭环流程。

**AI 输出（摘要）**

- 推荐②失物招领：发布 → 检索 → 认领申请 → 发布者审核 → 确认归还，天然是闭环，状态流转清晰，容易做单元测试。
- 指出二手交易涉及支付/信誉，自习室预约涉及时间片冲突，工作量都超出单人实训范围。
- 亮点建议：**"可能是你的那一件"智能匹配**——用户发布寻物时，系统自动从已发布的招领信息里推荐最相似的几条。

**我的人工判断**

- 接受选题与亮点方向。
- **否决**了 AI 顺口提议的"接一个大模型 API 来做语义匹配"：本机没有稳定可用的 Key，云端还会引入超时与费用，答辩现场一旦网络抖动就演示失败。改为**纯函数算法 + 单元测试**，可控、可解释、可离线跑。

**产出**：`spec.md` 定位、用户故事、5 个核心功能、1 个亮点功能。

---

## 第 1 轮：数据层选型（PGlite / pg 双驱动）

**我的提示词**

> 本地要能零配置跑起来（不装 Postgres），线上要能接标准 Postgres。请设计一层数据访问模块，两种驱动共用同一套 SQL，并且建表语句内联，不要额外的 migration 工具。

**AI 输出**：`src/lib/db.ts` —— 有 `DATABASE_URL` 走 `pg.Pool`，否则走 `@electric-sql/pglite`（`file://./data/pgdata` 落盘，`memory://` 跑测试）；统一 `query / queryOne / withTransaction / ping / truncateAll`；`SCHEMA_SQL` 内联建 `users / items / claims` 三表 + 5 个索引。

**我的人工判断**

- 补了一个要求：`withTransaction` 必须接收回调并在异常时回滚，因为"通过某条认领后其余申请自动 rejected"是典型的跨行事务，不能靠多条独立 `UPDATE` 拼。
- 要求 `ping()` 供 `/health` 使用，避免健康检查只返回 200 却不验证数据库。

---

## 第 2 轮：接口骨架与统一错误处理

**我的提示词**

> 所有 API 路由统一用 `withApi(name, handler)` 包裹：统一 try/catch，异常转 500 JSON，正常请求打一条结构化访问日志（不要用第三方日志库）。参数校验必须在服务端做，返回 400 且带字段级错误。别把 secret 写进代码。

**AI 输出**：`src/lib/http.ts`（`ok/badRequest/unauthorized/forbidden/notFound/conflict` + `logEvent` + `withApi`）、`src/lib/validation.ts` 字段级校验、`src/lib/session.ts` 用 `crypto.createHmac` 自签 Cookie（HttpOnly / SameSite=Lax / 生产 Secure）、`src/lib/rate-limit.ts` 登录注册限流 10 次/分钟。

**我的人工判断**

- 要求口令用 `bcryptjs` cost 10，不许自己写哈希。
- 要求 `.env.example` 只放占位符，`.gitignore` 排除 `.env*` 与 `data/`。

---

## 第 3 轮：翻车 #1 —— 校验规则与测试用例自相矛盾（被 vitest 捕获）

**我的提示词**

> 按 spec 里的验收标准补一套 API 级自动化测试，直接 import 路由函数调用，不要起服务器。

**AI 输出**：`tests/api/auth.test.ts`、`tests/api/items.test.ts`、`tests/api/claims.test.ts`、`tests/unit/matching.test.ts` 等。

**真实报错（首次 `npm run test`，节选）**

```
FAIL  tests/api/items.test.ts > 发布信息 > 未登录发布返回 401
TypeError: Cannot read properties of undefined (reading 'id')
 ❯ tests/api/items.test.ts:23:31
```

**根因分析**：AI 在同一轮里生成了两条互相矛盾的约束——校验规则要求"昵称 1~20 字（AI 最初写的是 2~20 字）"，而测试用例里用了单字昵称"甲""乙"注册。注册被 400 挡掉 → 没有拿到会话 Cookie → 后续发布请求返回 401 → 测试里读 `user.id` 时报 undefined。

**我的判断与修改**：这是**规则比测试更不合理**（真实校园场景允许两字姓名被简写为单字昵称，但"甲""乙"这种占位昵称在真实数据里也存在），因此**改规则不改测试**：

```diff
- if (nickname.length < 2 || nickname.length > 20) {
+ if (nickname.length < 1 || nickname.length > 20) {
```

改完 `24 passed`。这条翻车说明：AI 一次生成的"业务规则"和"测试用例"之间可能互相打架，**跑一遍测试是唯一可靠的发现方式**，肉眼审代码看不出来。

---

## 第 4 轮：翻车 #2 —— 种子脚本落盘目录不存在（被 Node 运行时捕获）

**我的提示词**

> 写一个种子脚本，造 3 个演示账号和 12 条校园场景信息，要能 `-- --reset` 清空重来。

**真实报错**

```
Error: ENOENT: no such file or directory, mkdir 'D:\...\campus-lost-found\data\pgdata'
    at Object.mkdirSync (node:fs:1:1)
    at getPglite (file:///D:/.../src/lib/db.ts:41:24)
```

**根因**：PGlite 只会创建数据目录的最后一级，父目录 `data/` 不存在时直接失败；而 `data/` 又被 `.gitignore` 排除，所以新克隆的仓库首次运行种子脚本必然踩到。

**修复**：

```diff
+ mkdirSync(dirname(path), { recursive: true });
  const pg = new PGlite(path);
```

**附带判断**：这个坑只在"干净环境首次运行"出现，本地开发机上因为有历史目录反而不会暴露——所以我在 README 里明确写了"首次运行先 `npm run seed`"。

---

## 第 5 轮：平台迁移（GitHub 不可达的真实测速与决策）

**我的提示词**

> 我要按任务书用 GitHub Actions + Vercel 上线。先帮我在本机实测这些站点到底能不能连，别凭印象。

**真实测量（`curl -o NUL -w "%{http_code}"`，本机直连）**

| 目标 | 结果 |
| --- | --- |
| `github.com` / `api.github.com` | `000`（连接超时） |
| `gitlab.com` | `000` |
| `gitee.com` | `200` |
| `vercel.com` | `200` |
| `cloudflare.com` | `200` |
| `render.com` | `000` |

**AI 的建议**：既然 GitHub 不通，改用 Gitee 托管 + Vercel 部署。

**我的判断**：任务书要求"CI/CD 平台实现安装依赖→lint→测试→构建→部署"，Gitee Go 免费版并发与可用性都不稳定，而且 Vercel 拉不到 Gitee 仓库。后来本机开启了代理，**重新实测 GitHub 返回 200**，于是按原计划走 GitHub + 云平台构建流水线，并把测速过程与结论写进 README 的"平台选择说明"，避免被当成"临时换平台凑数"。

**留下的人工痕迹**：切换平台后，我要求把 `vercel.json`、Vercel CLI 登录残留全部清掉，仓库里只保留最终生效的一套流水线。

---

## 第 6 轮：翻车 #3 —— 构建产物生成后类型检查突然失败（被 CI 捕获）

**背景**：本地 `npm run typecheck` 单独跑一直是绿的；但把 `npm run ci`（lint → typecheck → test → build）串起来跑，或者先 `next build` 再 typecheck，就会红。

**真实报错（`npm run ci`，节选）**

```
.next/types/app/api/items/[id]/route.ts(49,7): error TS2344:
Type '{ __tag__: "GET"; __param_position__: "second"; __param_type__: Ctx | undefined; }'
does not satisfy the constraint 'ParamCheck<RouteContext>'.
  Types of property '__param_type__' are incompatible.
    Type 'Ctx | undefined' is not assignable to type 'RouteContext'.
```

**根因**：`withApi` 返回的处理函数把上下文参数写成了 `ctx?: Ctx`，方便测试里"只传 request"的调用；但 Next.js 15.5 会在 `next build` 时生成 `.next/types/**`，用 `RouteContext` 去校验第二个参数类型，`Ctx | undefined` 里的 `undefined` 导致校验失败。**只有先 build 再 typecheck 才会暴露**，所以单独跑 typecheck 看不见。

**修复**：给 `withApi` 加函数重载——最后一个签名固定为必传 `ctx: Ctx`（供 Next 类型系统取用），前一个签名保留可选参数（供测试调用），实现体内仍做兜底：

```ts
export function withApi<Ctx = unknown>(
  name: string,
  handler: (req: Request, ctx: Ctx) => Promise<Response>,
): {
  (req: Request, ctx?: Ctx): Promise<Response>;
  (req: Request, ctx: Ctx): Promise<Response>;
} { /* ... */ }
```

**复盘**：这条直接推动了流水线顺序的确定——**typecheck 必须放在 build 之后或与 build 同轮**，所以 `npm run ci` 的顺序被固定成 `lint → typecheck → test → build`，且 CI 里再去跑一次 `npm run ci` 级别的串联，才能抓出这类"单跑绿、串跑红"的问题。

---

## 第 7 轮：部署与线上验收

**我的提示词**

> 部署到公网，要求 HTTPS、`/health` 能返回数据库状态、演示账号能登录。部署完用脚本自动验一遍，别只看首页能打开。

**AI 输出**：`scripts/smoke.ts`（`npm run smoke -- <url>`）——依次验证 `/api/health`、首页含站点标题、`/items` 列表页、演示账号登录、`/api/items` 返回条数、未知路径返回 404。

**我的人工判断**：把冒烟脚本接进部署之后的手动验收步骤，并作为报告"线上验收"一节的证据来源；冒烟结果与截图一一对应。

---

## 复盘：AI 在这类任务里可靠与不可靠的地方

| 环节 | AI 表现 | 我的结论 |
| --- | --- | --- |
| 需求拆解、接口契约、文档骨架 | 强，一次就能给出可用结构 | 可以直接用，但**验收标准必须自己写** |
| CRUD 与页面样板 | 强，改样式成本低 | 适合让它批量产出 |
| 业务规则与测试用例同时生成 | **弱**，会自相矛盾（第 3 轮） | 必须跑测试，肉眼看不出 |
| 环境相关的一次性配置 | **弱**（第 4 轮 mkdir） | 干净环境跑一遍才算验证过 |
| 框架版本相关的类型细节 | **弱**（第 6 轮） | 以 CI 串联结果为准，不以单命令为准 |
| 线上可用性判断 | 不可靠，会顺着我说"应该能通" | 一律用 `curl` / 冒烟脚本实测 |

**一句话总结**：AI 把"写代码"的边际成本压到很低，但把"验证"的责任推给了人——本项目 3 次翻车全部由**测试、运行时或 CI** 抓出，没有一次是靠读代码发现的。

---

## 第 8 轮：门禁实战——让流水线真的拦住一次错误

**我的提示词**

> 现在流水线是绿的，但我需要证明它真能拦人。故意把匹配阈值改坏，推上去看 CI 和部署会不会红；然后回滚，确认能恢复。

**AI 输出**：把 `MATCH_THRESHOLD` 从 `0.3` 改成 `0.9`，并提交 `chore(match): 阈值误调至 0.9`。

**实际结果（真实发生）**

| 环节 | 结果 |
| --- | --- |
| 本地 `npm run test` | 2 个用例失败（`tests/unit/matching.test.ts` 的 Top5 断言与阈值边界断言） |
| GitHub Actions（run 51769338697） | 结论 `failure`，在 test 阶段红灯 |
| Netlify 构建（deploy 6b2e42ffc8a19a9212d166f4） | `error`：`Build script returned non-zero exit code: 2`，**线上仍是上一个成功版本**，没有被坏代码顶掉 |
| 回滚提交 `c1c862b` | 恢复 `0.3`，本地 24 条用例全绿，Actions 与 Netlify 双双恢复成功发布 |

**我的人工判断**：这一步把"CI/CD"从概念变成了可验证的事实——失败是真的被拦住，恢复是真的自动发布，回滚成本是一条 commit。报告里的失败截图与恢复截图都来自这两次真实运行，不是构造的。

---

## 第 9 轮：部署踩坑——Supabase 直连在 Serverless 上挂住

**现象**：Netlify 首次构建成功、`Published`，但打开首页 500、`/api/health` 请求一直挂到超时。

**排查顺序**

1. 站点被 SSO 保护（`sso_login=true`）导致 401 → 关闭后变成 500，排除权限问题；
2. 确认环境变量 `DATABASE_URL`、`SESSION_SECRET` 都已注入（Netlify Env API 读回明文，scope 含 builds/functions/runtime）；
3. 对比 DNS：`db.<ref>.supabase.co` 只有 **AAAA（IPv6）** 记录，而 AWS Lambda 侧没有 IPv6 出口 → TCP 握手挂住 → 请求超时被兜底成 500。

**修复**：改用 Supavisor 连接池地址（IPv4）。遍历各区域主机名后定位到本项目实际区域，最终串为 `postgresql://postgres.<ref>:***@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`，用户名为 `postgres.<project-ref>` 形式。替换 Netlify 环境变量后重新部署，`/api/health` 返回 `{"status":"ok","db":"up","driver":"postgres"}`，冒烟脚本 6/6 通过。

**复盘**：本地能连不等于线上能连——本地有 IPv6，Serverless 没有。这类"环境差异"只有跑到真实平台上才会暴露，属于 AI 完全无法预判、必须实测的一类问题。
