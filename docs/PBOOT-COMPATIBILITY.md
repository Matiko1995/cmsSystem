# PbootCMS -> Nuxt 兼容性审计

依据 PbootCMS 官方仓库 README 的功能清单，以及 `apps/api`、`apps/home` 的控制器结构，对当前 Nuxt 4 项目进行核对。

## 当前结论

当前项目已具备前台 SSR、SQLite/D1 内容与站点管理、结构化内容 API、自定义模型字段、表单、媒体管理、多管理员、服务端 RBAC、持久化审计日志，以及带预检、资源改写、备份和回滚的 Pboot 模板目录导入。公开留言、自定义表单和内容评论已接入持久化限流、蜜罐、可选 Turnstile 与 Resend 通知；Pboot 评论支持旧数据、父子回复、审核状态和后台管理，导入模板中的表单支持无刷新提交。会员注册、登录、资料修改、找回密码、我的评论和认证上传已实现，导入的 Pboot 双 MD5 密码会在首次成功登录后自动升级。D1 核心与后台链路已有隔离式契约测试；PbootCMS V3.2.34 官方默认模板（提交 `6dfc5ed4de47aa0a267b460495246dbee1fa284f`）的首页、列表、详情和单页已通过真实目录导入与渲染回归。

## 功能对照

| PbootCMS 功能 | 当前状态 | Nuxt 侧实现/建议 |
| --- | --- | --- |
| 自定义模板 | 已实现迁移闭环 | 首页、列表、详情、单页均接入实际前台路由；完整 HTML 页面集、include 和静态资源可预检、导入、激活及回滚，栏目按 `listtpl` / `contenttpl` 选择对应源码 |
| 站点信息后台配置 | 已实现 | `/admin/settings` + SQLite `site_settings` |
| 无限级栏目 | 基础实现 | `content/categories/*.yml` 支持 `parent` 字段，前台导航可查询 |
| 自定义内容模型 | 基础实现 | `/admin/model-fields` 创建模型，复用文章/图集/单页基础渲染类型 |
| 自定义内容字段 | 基础实现 | 模型字段定义，内容编辑器写入 `ext`，API 与通用前台路由读取 |
| 专题/单页 | 可扩展 | 增加 `pages` page collection |
| 列表内容管理 | 已实现 | `/admin` 本地 CRUD + Nuxt Studio 编辑 |
| 内容复制/移动 | Studio 开发态支持 | 通过文件操作和 Git 管理 |
| 自定义栏目/内容 URL | 基础兼容 | 导入 `scode`、内容 ID、filename/outlink 到 `legacy_routes`，常见列表、详情及分页旧地址服务端 301；任意自定义表达式需补映射 |
| 多语言区域建站 | 核心迁移与路由已实现 | `ay_area`、栏目树及内容按 `acode` 导入，启用语言通过 `/{locale}` 形成可分享、可索引的独立首页、列表、详情、自定义模型路由和 sitemap；导航、模板链接与 HTML `lang` 保持语言前缀，区域间不回退泄漏内容；站点资料、企业资料、幻灯片和友情链接暂取默认区域记录 |
| 手机独立模板/域名 | 不建议原样迁移 | Nuxt 响应式布局；必要时使用 hostname middleware |
| 列表分页 | 已实现基础能力 | 文章、图集列表支持 URL 查询分页 |
| 页面 SEO | 部分 | `useSeoMeta` 已有；还需 sitemap/OG/Twitter/schema.org |
| 在线留言 | 已实现 | Nitro 提交 API、后台状态管理与删除 |
| 内容评论与回复 | 已实现 | 导入 `ay_member_comment`，兼容 `{pboot:comment}` / `{pboot:commentsub}`、匿名与会员提交、父子回复、默认待审、后台审核和“我的评论” |
| 会员中心 | 核心闭环已实现 | 导入会员组、会员及 `ay_member_field` 字段定义，兼容注册、登录、资料修改、退出、找回密码、旧密码升级及会员会话；动态会员字段支持必填、长度、启停和排序，旧会员宽表值写入 `members.profile`，后台支持会员审核启停、资料、积分、分组、改密、会员组及会员字段 CRUD |
| 会员上传 | 已实现 | 登录会员可上传受校验的图片和常见文档；本地写入 `public/uploads`，Cloudflare 生产环境使用 `MEDIA_BUCKET` R2 binding |
| 多组幻灯片 | 已实现基础模型 | `content/slides.yml` + 首页幻灯片展示 |
| 友情链接 | 已实现基础模型 | `content/links.yml` + 首页友情链接展示 |
| 自定义表单 | 已实现 | 表单定义、字段验证、公开提交、持久化限流、后台记录；Pboot 模板表单使用无刷新提交 |
| 多条件筛选 | 基础实现 | 文章、图集支持关键词和栏目筛选 |
| 多条件搜索 | 基础实现 | SQLite FTS 和生产仓储关键词查询 |
| 验证码开关 | 已实现 | 配置 Turnstile site key 和 secret 后，联系页及 Pboot 模板表单同时启用服务端校验 |
| 留言发送邮件 | 已实现可选通知 | 配置 Resend 后发送文本通知；通知失败不回滚已经持久化的提交 |
| API 对接 | 基础实现 | Nuxt server routes、公开读取/提交边界、后台会话与 RBAC；仍需正式版本化 DTO |
| 小程序/APP | 未实现 | 先提供只读 JSON API，再接客户端 |
| Ajax 远程数据 | 已具备基础能力 | `$fetch` / `useFetch` |
| 自定义标签 | 企业站与会员核心已兼容 | 支持官方 V3.2.34 默认模板所用的站点/公司变量、栏目、幻灯片、列表、条件、分页、位置、相关内容、上下篇、多图、二维码、评论、表单和会员标签；第三方插件自定义标签需逐站适配 |
| 伪静态 URL | 已具备基础能力 | Nuxt history/SSR 路由 |
| 动态缓存 | 部分 | Nitro route rules/cache；不能把编辑内容永久缓存 |
| 角色管理/权限 | 已实现 | 持久化角色、权限集合、API 按方法鉴权、后台菜单与路由保护 |
| 多用户后台 | 已实现 | 管理员 CRUD、密码更新、启停、角色绑定和会话失效 |
| 系统日志 | 已实现 | 登录、退出、后台写操作、数据库导出和权限拒绝均写入持久化审计表 |
| 数据库管理 | 未实现 | 不建议暴露通用 SQL；使用迁移和受限管理 API |
| 在线升级 | 未实现 | Git/CI/CD 发布，不在站点内替换代码 |
| 自定义 URL 规则 | 部分 | SQLite/D1 旧路由注册表与服务端 301 已实现；无法从旧数据库反推的任意正则表达式需按站点补充 |

## D1 生产存储

`server/utils/d1-repository.ts` 使用请求事件中的 Cloudflare `DB` binding，覆盖认证、RBAC、审计、站点与企业设置、模板、栏目、模型字段、内容、多语言、幻灯片、链接、留言、表单、提交限流、旧 URL、媒体元数据、会员与会员字段、回收站、标签、sitemap、状态和导出。`scripts/verify-d1-core.mjs` 从空库执行 Wrangler 迁移并验证主要 CRUD、栏目过滤、会员字段、旧路由与限流计数；`npm run cloudflare:build` 验证 Worker bundle 不包含 Netlify/Postgres 驱动。部署说明见 [`CLOUDFLARE-DEPLOYMENT.md`](./CLOUDFLARE-DEPLOYMENT.md)。

## Pboot 字段映射

PbootCMS `ay_content` 中的 `title`、`subtitle`、`author`、`source`、`date`、`ico`、`pics`、`picstitle`、`content`、`tags`、`keywords`、`description` 已映射为：

- 文章：`content/articles/*.md`
- 图集：`content/galleries/*.md`，其中 `pics/picstitle` 对应 `images[]` 的 `id/alt/caption`
- `ico` 对应 `cover.id`，生产环境存 Cloudflare Images ID

## 建议实施顺序

1. **内容运营基础**：栏目树、站点配置、分页、搜索、筛选、SEO sitemap。
2. **企业站功能**：幻灯片、友情链接、留言、自定义表单、邮件通知。
3. **开放平台能力**：只读 API、Webhook、缓存策略、小程序/APP DTO。
4. **身份与治理**：认证、角色权限、日志、审计、备份；再决定是否需要生产 Studio 发布。

## Pboot 数据库导入

`scripts/import-pboot-sqlite.mjs` 支持 PbootCMS SQLite 的模型、扩展字段、栏目树、栏目模板分配、内容、多图、自定义表单、会员组、会员、会员扩展字段、站点 SEO 和旧 URL 导入，并保留原始栏目 `scode`、`listtpl`、`contenttpl` 与内容 ID 供模板筛选和页面选择。命令默认 dry-run，`--apply` 写入前使用 SQLite 原生备份 API 创建一致性备份，并按来源内容 ID 幂等更新。`npm run cms:verify-pboot-import` 使用临时数据库验证完整导入链。操作说明见 [`PBOOT-DATABASE-IMPORT.md`](./PBOOT-DATABASE-IMPORT.md)。

## Pboot 模板目录导入

`scripts/import-pboot-template.mjs` 支持首页、列表、详情、单页、include 和静态资源导入，改写模板路径、HTML 资源属性及 CSS URL。命令默认 dry-run，`--apply` 写入，`--activate` 切换当前站点；重复导入会备份被替换目录，失败会回滚数据库和文件系统。隔离式集成验证覆盖资源改写、重复导入、故障回滚和危险文件拒绝。操作说明见 [`PBOOT-TEMPLATE-IMPORT.md`](./PBOOT-TEMPLATE-IMPORT.md)。

官方模板回归命令：

```bash
npm run cms:verify-pboot-official -- /path/to/PbootCMS/template/default
```

该检查使用临时数据库实际执行模板导入，再以代表性栏目、内容、幻灯片和分页上下文渲染四类页面，验证核心循环、条件、include、`scode` 筛选和字段标签无残留。导入模板中的外部与内联脚本会按原始顺序在客户端激活；模板属于站点管理员可信代码，不能导入不可信来源。

## 不应直接照搬的功能

- PbootCMS 的 PHP 模板标签应改成 Vue/MDC 组件和 typed collection query。
- SQLite/数据库在线管理不应暴露为通用 SQL 管理器；Nuxt 生产环境使用迁移和受限 API。
- 后台在线升级应改为 Git + CI/CD，避免站点进程自我替换。
- 手机独立模板应优先改为响应式 CSS，只有业务确实需要时才做独立域名/主题。
