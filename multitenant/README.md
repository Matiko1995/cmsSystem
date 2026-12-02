# 众晨 / 沧瀚多租户 CMS

这是与旧 Nuxt 原型并行的新实现。旧项目和提供的 `homepage` 原始目录没有被覆盖。目前包含众晨双语主题和沧瀚英文主题，两个真实客户的云端开通与正式发布仍需独立验收。

## 原生 CMS 独立验证

已放弃 ContiNew 接入，继续使用现有 Next.js + Supabase 架构。`validation/README.md` 提供真实本地 Auth/Postgres、双租户 RLS、Blobs 本地模拟器和原生产品管理流程的独立验收环境（端口 `3410/3420`，不是下方的只读预览）。运行 `npm run validation:prepare`、`npm run validation:start`、`npm run validation:verify`；结果与边界见 `validation/VERIFICATION.md`。不要将 `validation/runtime/` 上传到部署环境。

## 本地预览

客户 CMS 的 `/admin` 已改为客户端隔离挂载的 **Vue 3 + Element Plus** 工作台，Next.js 继续负责域名解析、服务端鉴权、API 与前台路由。文章、产品、单页的编辑视图完全替换列表，而不是追加在表格下方；文章正文使用开源 Tiptap 文档式编辑器。主平台聚合后台本轮没有重写。

列表支持搜索、栏目/状态筛选和每页 10 条分页；编辑视图支持保存后继续编辑、发布/下架、未保存离开确认、Ctrl/⌘ S、双语切换、封面与 SEO。`/admin#articles` 打开文章列表，`/admin#articles/edit/<id>` 是可恢复已保存内容的客户端直链；草稿内容本身不写入 URL 或浏览器存储。当前分页基于服务端已加载集合，不是数据库级分页。

富文本支持标题、字号、加粗/斜体/下划线、颜色、对齐、列表、链接、表格和当前租户资源库图片。服务器只保留允许的 HTML/样式，并校验正文图片属于当前租户且为公开图片；正文引用中的附件不能删除。迁移后的主题区块页继续使用区块编辑，避免将既有版式转换为普通富文本。没有宣称支持 Word 文件导入、修订追踪、协同编辑、自动草稿或定时发布。

本轮验收见 `validation/EDITOR-VERIFICATION.md`；运行 `npm run test:editor` 进行富文本安全单元测试，`npm run validation:verify` 进行本地双租户集成回归。

在此目录执行：

```sh
npm ci
npm run dev
npm run dev:platform
```

分别在两个终端启动。客户站端口为 `3100`，主平台端口为 `3200`。

众晨使用 `http://localhost:3100`；沧瀚使用 `http://canghan.localhost:3100`。主题由经过校验的 Host 决定，不通过访客可修改的查询参数选择。

沧瀚首页 `/`、产品 `/products`、12 个产品详情 `/products/<slug>`、关于 `/about`、联系 `/contact`、后台 `/admin` 均可本地预览。首版仅英文，不复制众晨内容，也不伪造中文翻译。迁移清单、开通 dry-run、图片导入和上线前置条件见 `docs/CANGHAN_MIGRATION.md`。

以下双语 URL 对应众晨主机：

- `/en`、`/zh`：英文、中文首页。
- `/en/products`、`/zh/products`：产品列表；六个产品详情已接入。
- `/en/articles`、`/zh/articles`：技术文章及摘要详情。
- `/en/contact`、`/zh/contact`：联系与询盘。
- 客户站 `/admin`：产品、文章、单页、栏目、首页区块、附件、设置、询盘。
- 主平台 `/admin`：客户域名、授权、货源池、类目映射、违规词、任务、审计。

未配置环境时，开发模式使用**明确标识的只读预览**。编辑界面可查看，但不把浏览器内的临时变化伪装成数据库保存；不提供默认密码，不发送询盘，不在本地文件系统持久化客户上传。

生产模式不会自动回退到示例数据。生产构建后若只想本地预览，使用 `CMS_MODE=preview npm run start` / `CMS_MODE=preview npm run start:platform`。预览仅接受本机端口；远程预览必须同时配置 `CMS_ALLOW_PREVIEW_DEPLOY=true` 和精确的 `CMS_PREVIEW_HOST`，并保持禁止搜索引擎索引。

## 整站模板独立预览

标准模板样板位于 `templates/enterprise-standard/`，包含用户要求的八个 HTML 页面，以及通用单页、404、共享片段、配置契约与中英文示例内容。运行 `npm run dev:templates`，访问 `http://127.0.0.1:3430/zh` 或 `/en`。这是独立预览应用，不会切换众晨/沧瀚主题或访问客户数据库。

支持搜索、分类、分页、详情关联、文章前后篇和移动导航；服务端输出逐页 SEO/JSON-LD，预览强制禁止索引。询盘只做本地格式校验，不发送。真实数据库、租户 SEO/sitemap、后台装修与发布流程属于后续阶段。开发说明见 `templates/enterprise-standard/README.md`，验收见 `validation/TEMPLATE-VERIFICATION.md`。

## 原有五步交付状态

1. **前台迁移：已实现并本地验证。** 保留原有青绿/琥珀视觉、中英文、材料对比和动画。产品、文章由数据驱动。
2. **租户基础：已实现，数据库权限经过本地 PostgreSQL 引擎验证。** 独立 Schema、RLS、DNS TXT 域名确认、Supabase Auth 成员关系、受限运行角色。
3. **后台管理：已实现，构建及只读界面已验证。** 云端真实登录、保存和 Blobs 上传仍须配置后验收。
4. **授权同步：已实现，本地数据库流程已验证。** 授权字段导出、outbox、Webhook、定时补偿、过滤/类目映射、去重、撤销/过期/源下架、审计。
5. **生产切换：未执行。** 迁移脚本、两份部署配置和验收清单已准备；需要项目环境与真实内容确认，不会擅自修改域名或线上数据库。

## 代码结构

整站模板系统总体方案见 `docs/SITE_TEMPLATE_PLAN.md`。第一阶段标准 HTML 模板包、受控编译和独立样板预览已实现；真实租户数据接入、装修配置管理和正式发布仍待后续阶段完成。

- `apps/storefront`：客户前台与客户 CMS；不能配置同步数据库或维护凭据。
- `apps/platform`：平台管理、聚合目录及同步入口。
- `packages/core`：校验、数据库访问、身份与租户上下文、受限同步、共享后台组件。
- `packages/core/seed/zhongchen.json`：从用户给定首页导入的双语初始内容，不作为生产数据库故障的回退。
- `database`：四个按顺序执行的 SQL 迁移。
- `scripts`：维护端迁移、客户开通、域名确认、首页导入。
- `netlify/platform-sync.mts`：每分钟唤起一次可靠任务处理。

首页采用版本化、受限标签的区块树，保留客户原版式，不执行 JSON 中的脚本、事件处理器或任意 CSS。产品和文章区块被动态数据组件替换。首页文案可在后台逐区块编辑；这不是任意脚本模板引擎或拖拽式设计器。

动画通过客户端组件按需加载。导入器为原场景生成生命周期适配版，卸载或切换减少动效偏好时取消动画帧、移除事件监听、断开 Observer，并释放几何体、材质、纹理与 WebGL 上下文。系统要求减少动态效果时不加载动画，以静态背景替代。第三方 Three.js 文件来自用户给定目录，原有文件内容保留。

## 环境与凭据边界

维护脚本读取本目录 `.env`。两个 Next 应用各自读取应用目录中的 `.env.local`。分别参考对应 `.env.example`，不要把维护环境文件复制到部署环境。

| 凭据 | 客户站 | 主平台 | 维护端 |
| --- | --- | --- | --- |
| Supabase URL、publishable key | 是 | 是 | 可选 |
| `CMS_DATABASE_URL`，用户名 `cms_web` | 是 | 是 | 设置角色密码时使用 |
| `SYNC_DATABASE_URL`，用户名 `cms_sync` | **禁止** | 是 | 设置角色密码时使用 |
| `MIGRATION_DATABASE_URL`，维护角色 | **禁止** | **禁止** | 是 |
| `service_role` key | 不使用 | 不使用 | 本实现不需要 |
| Netlify Blobs 凭据 | 是 | 不需要 | 不需要 |
| Webhook 密钥 | 是，按租户配置 | 是，允许轮换 | 按需生成 |

运行时拒绝用数据库所有者或 `BYPASSRLS` 角色代替 `cms_web` / `cms_sync`。身份由 Supabase `getUser()` 验证；服务端在事务内设置租户和用户上下文，连接归还后不残留。RLS 信任这个受控服务端；数据库登录凭据不能交给浏览器或客户。

客户 Schema 不需要加入 Supabase Data API 的 Exposed schemas，也不向 `anon`、`authenticated` 或同步角色授予这些 Schema 的直接访问权。同步角色只能执行限定函数，不能任意 `SELECT` 客户数据。

## 开通众晨

先在 Supabase 创建项目及客户管理员账号；配置维护连接，以及两条具有不同随机密码的运行连接。Serverless 使用合适的连接池连接，已禁用 prepared statements。

```sh
npm run db:migrate
npm run tenant:provision -- create \
  --id 00000000-0000-4000-8000-000000000001 \
  --name 众晨 \
  --host 客户的真实域名 \
  --user 客户管理员的Supabase用户UUID
```

开通是原子事务：创建独立 Schema、基础表、RLS、成员关系、双语种子内容。它不会给该客户自动授予聚合授权，也不会覆盖已存在的客户。

按照脚本输出添加 `_cms-verify.<客户域名>` TXT 记录，然后执行：

```sh
npm run tenant:provision -- verify-domain --host 客户的真实域名
npm run tenant:provision -- platform-admin --user 平台管理员的Supabase用户UUID
```

DNS TXT 验证不代替 Netlify 域名绑定和 TLS 配置。验证完成前，客户域名不能解析出有效租户。只信任 Host 到登记表的匹配，不采信客户端传入的租户或 Schema，也不把任意 `X-Forwarded-Host` 当作租户身份。

两个应用设置 `CMS_MODE=live`。平台还需设置精确的 `CMS_PLATFORM_HOST`，不含协议；客户与平台的登录 Cookie 不设置跨域 Domain。

## 授权与同步

平台后台登记已签署协议：签署主体、私有凭证引用、凭证 SHA-256、签署时间、有效期、允许字段以及可选产品范围。此登记**不代替真实签署或法律审核**。未登记有效授权前，平台导出函数不会读取客户产品正文。

首次同步前，为客户产品栏目配置平台类目映射。没有映射或命中违规词的产品停留在 `review`；不会猜测类目，也没有跳过规则的手动发布按钮。更新规则后会重新核对；这只是可配置词表过滤，不是完整的内容合规识别服务。

- 相同来源以 `(tenant_id, source_product_id)` 唯一标识；版本号阻止旧内容覆盖。
- 内容指纹用于识别相似产品，不合并或丢弃不同供应商的归属。
- 源产品事务同时写 outbox。保存成功后通知平台；通知失败仍由定时扫描补偿。
- Webhook 校验原始请求体 HMAC、五分钟时间窗、事件 UUID，支持多密钥轮换。
- Webhook 只接收来源 ID，不信任其携带的产品正文；同步时重新读取授权字段。
- 发布时再次检查授权、产品版本、类目映射和过滤规则。
- 撤销授权、源下架会同步清空货源池数据；过期授权立即从公开目录查询中排除，再由定时任务清理快照。
- `/api/catalog` 只返回仍有效授权下的已发布货源，不缓存响应。
- 图片文件暂不复制进平台货源池；授权导出主动排除 `cover`，避免未经许可的文件复制及撤权后 CDN 残留。

Webhook 配置格式：

```json
{"00000000-0000-4000-8000-000000000001":["至少32字符的当前随机密钥","可选的上一把随机密钥"]}
```

请求为 `POST /api/webhooks/products`，JSON 仅包含 `tenantId`、`productId`、`eventId`。`x-cms-timestamp` 是十位 Unix 秒数，`x-cms-signature` 为 `HMAC-SHA256(secret, timestamp + "." + rawBody)` 的小写十六进制值。客户站已实现发送器。

`POST /api/sync/scheduled` 使用 `Authorization: Bearer <CMS_CRON_SECRET>`。密钥至少 32 字符。调度与通知接口返回 202，任务持久化后由响应后处理执行；处理意外退出时由租约和下一轮调度恢复。当前每次唤起处理 10 个任务，适用于首批客户；上线后应监测队列积压，按规模调大批处理或迁移到独立后台消费者。

## 文件与表单

客户上传按 `tenant-<UUID>` 使用独立 Netlify Blobs store，元数据只进入该客户 Schema。不使用本地文件系统保存上传内容。仅接受通过文件头检测的 PNG/JPEG/WebP/PDF，最大 10MB；拒绝 HTML/SVG，PDF 始终私有。私有附件需要该租户管理员登录，不走 Image CDN。公开产品图在 Netlify 上通过 Image CDN 生成响应式尺寸。

应用共享的 JS/CSS/Three.js 是公开程序资产，不是客户私有上传。客户专属数据、页面配置和附件的访问边界由租户上下文及权限保证。公开网页和图片本来就可被访客下载，不能保证收回已下载副本。

询盘先按已验证域名落入客户 Schema，再由服务器转交 Netlify Forms。设置 `CMS_FORMS_ORIGIN` 为该客户站部署的 HTTPS Netlify 域名，启用 Forms 检测；`public/__forms.html` 提供构建期表单声明。公网表单的隐藏字段不能作为租户授权依据：CMS 以自身数据库记录为准，不把 Netlify 面板中任意提交反向导入为可信客户数据。

Forms 投递失败不会丢失已经保存的询盘。后台显示投递状态，可重试；超时重试可能在 Netlify 中形成重复通知，以 `inquiry-id` 对照去重。匿名图纸上传未开放，前台提示先联系团队确认安全传输方式；后台支持登录后的私有 PDF 上传。

## Netlify 部署与切换

建立两个独立站点，分别使用 `apps/storefront/netlify.toml` 和 `apps/platform/netlify.toml`。两份配置的 base 都是仓库内 `multitenant`，但 publish 指向不同应用的 `.next`，平台配置额外启用定时函数。设置对应应用为 package directory，并确认构建日志启用了 Next.js Runtime。

在 Netlify 的构建设置中分别核对以下值；Base directory 和 Package directory 从仓库根目录计算，Publish directory 从 Base directory 计算：

| 设置 | 客户站 | 主平台 |
| --- | --- | --- |
| Base directory | `multitenant` | `multitenant` |
| Package directory | `multitenant/apps/storefront` | `multitenant/apps/platform` |
| Build command | `npm run build:storefront` | `npm run build:platform` |
| Publish directory | `apps/storefront/.next` | `apps/platform/.next` |

Package directory 需要在 Netlify 界面设置，不能只靠 `netlify.toml` 声明。先检查构建日志实际加载的是对应应用内的配置，再进行部署验收。

**旧仓库根目录的 `netlify.toml` 仍然属于 Nuxt 原型。** 创建新站点时必须选用新版对应配置，不能沿用旧配置；本轮没有链接或部署真实 Netlify 站点，也未验证其云端运行时。

上线检查：

1. 完成 Supabase 迁移、管理员创建、角色权限审查与备份。
2. 先部署测试域名，检查用户登录、跨域拒绝、CRUD、公开/私有上传及 CDN。
3. 确认 Netlify 识别 `contact` 表单且询盘真实入库/送达，错误可重试。
4. 登记真实授权，配置类目映射，验证修改、删除、撤权和过期都能同步。
5. 核对真实产品照片、完整文章、联系邮箱、法律页面、宣传数字和域名 SEO。
6. 确认未知域名返回 404，客户与平台路由权限独立，备份和回退目标明确。
7. 验收后再改 DNS。保留旧 Nuxt 构建和原始 homepage 作为回退素材。

## 来源与待补内容

源目录为用户提供的众晨 `homepage` 及相邻 `hero-banner`。可重新运行导入，但这会重建种子文件及主题资源，不修改生产数据库：

```sh
npm run source:import -- /absolute/path/to/homepage
```

导入了 6 类产品及双语规格、3 篇技术文章的**首页摘要**，没有凭空生成原站完整文章。原素材中的实拍图片、待确认邮箱和法律文本占位仍需补齐；新增产品插图明确标注为示意图。`35+ 年`、`7,000 t` 等沿用原稿，未被本轮独立核实。不要直接把当前种子内容当作最终对外发布内容。

后续第二个客户到位时：补充其独立主题/内容种子，运行同一开通与域名验证流程，再由其真实授权决定是否进入货源池。无需修改众晨 Schema 或复用其附件。

## 验证

```sh
npm run typecheck
npm run build
```

本轮还使用临时 PGlite PostgreSQL 实例执行了迁移、RLS、双租户越权、授权范围、幂等与撤权验证；并进行了本地 HTTP 和浏览器检查。它验证数据库逻辑，不替代真实 Supabase Auth、连接池、Netlify Functions/Blobs/Forms/Image CDN 及 DNS/TLS 的云端验收。详细结果见 `VERIFICATION.md`。
