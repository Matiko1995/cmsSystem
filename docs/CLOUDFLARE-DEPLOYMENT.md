# Cloudflare 分发部署

本项目面向企业独立部署，生产环境使用 Cloudflare Workers + D1 + Cloudflare Images。

## 1. 创建 D1

```bash
npx wrangler login
npx wrangler d1 create fieldnote-cms
```

将命令输出的 `database_id` 写入 `wrangler.toml`。每个企业建议创建独立的 D1 数据库和 Worker，数据彼此隔离。

## 2. 初始化数据库

```bash
npm run cloudflare:migrate:remote
```

迁移文件位于 `server/database/migrations/`。本地开发仍然使用 `data/cms.sqlite`，不会修改 Cloudflare D1。

## 3. 配置站点和图片

在 Cloudflare Worker 的环境变量中配置：

- `NUXT_PUBLIC_SITE_URL`
- `NUXT_CLOUDFLARE_IMAGES_ACCOUNT_HASH`
- `CMS_STORAGE_DRIVER=d1`

Wrangler 中的 D1 binding 名称固定为 `DB`，Nuxt Content 和 CMS API 共用此绑定。

图片字段保存 Cloudflare Images ID；上传和变换由 Cloudflare Images 完成。

### 公开表单保护与通知

留言和自定义表单默认启用按访客哈希和接口范围持久化的频率限制，不保存原始 IP。默认每 10 分钟允许 5 次提交，可通过 Worker 环境变量调整：

```text
CMS_SUBMISSION_RATE_LIMIT=5
CMS_SUBMISSION_RATE_WINDOW_SECONDS=600
CMS_SUBMISSION_HASH_SECRET=<random-secret>
```

需要 Turnstile 时同时配置 `NUXT_PUBLIC_TURNSTILE_SITE_KEY` 和 secret `TURNSTILE_SECRET_KEY`。只有配置 secret 后服务端才强制校验；不要只配置其中一项。联系页和导入 Pboot 模板中的 CMS 表单都会自动渲染验证控件。

邮件通知使用可选的 Resend 配置：

```text
RESEND_API_KEY=<resend-key>
CMS_NOTIFICATION_EMAIL=owner@example.com
CMS_NOTIFICATION_FROM=CMS <notifications@example.com>
```

提交先写入 D1，再发送通知；邮件服务失败只记录服务端错误，不丢失询盘。

会员找回密码复用 `RESEND_API_KEY` 和 `CMS_NOTIFICATION_FROM`，发送 30 分钟有效的一次性重置链接。`NUXT_PUBLIC_SITE_URL` 必须设置为公开站点地址；令牌仅以 SHA-256 哈希写入 D1，重置后会清除该会员的全部旧会话。

会员上传在 Cloudflare 环境必须配置 `MEDIA_BUCKET` R2 binding。未配置时接口返回 503，不会把二进制内容写入 D1；D1 仅保存媒体元数据。

## 4. 构建和发布

```bash
npm run cloudflare:build
npx wrangler deploy
```

`NITRO_PRESET=cloudflare_module` 只用于生产构建。本地 `npm run dev` 继续使用 Node.js 和 SQLite 文件。

## 运行时说明

Cloudflare Workers 不支持 Node 原生 SQLite 文件和 `better-sqlite3`。当前 D1 适配层覆盖管理员登录与会话、RBAC、会员、会员组与动态会员字段管理、审计日志、站点设置、企业资料、模板、区域语言、栏目与翻译、模型与字段、内容与翻译、多语言 sitemap、幻灯片、友情链接、留言、表单、提交限流、Pboot 旧 URL 301、媒体元数据、回收站、标签、状态和 JSON 导出。Cloudflare 构建会隔离本地 SQLite 与 Netlify/Postgres 驱动。

执行本地隔离验证：

```bash
npm run cms:verify-d1-core
```

该命令从空库依次执行全部 D1 迁移，再通过 D1 prepared statement/batch 兼容接口验证主要 CRUD，不访问远程 Cloudflare 账号。生产构建验证：

```bash
npm run cloudflare:build
```

### 媒体与恢复边界

- D1 只保存媒体元数据。先上传到 Cloudflare Images 或 R2，再通过媒体管理接口登记 `providerId` 和 URL；Worker 不写本地 `public/uploads`。
- CMS JSON 导出支持 D1。大批量 JSON 导入在 D1 上明确禁用，避免超过 batch 限制后形成部分恢复；生产恢复使用 Cloudflare D1 Time Travel 或 Wrangler。
- Markdown 仅保留为导入导出格式，日常内容以 D1 为准。
