# Netlify CMS 后续里程碑

当前仓库已完成访客前台第一阶段，现有本地内容接口仍基于 Nuxt + SQLite/Cloudflare 兼容实现。要切换到用户要求的 Netlify 技术栈，建议按以下顺序迁移，避免先做后台却没有可验证的内容体验。

## 里程碑 1：Netlify 运行时

- 保留现有 Nuxt 页面组件，迁移到 TanStack Start 或团队确认的 Netlify 兼容全栈框架。
- 将服务端读写接口拆为 Netlify Functions；只有需要低延迟边缘响应的公开读接口再使用 Edge Functions。
- 通过 `NETLIFY_DATABASE_URL` 连接 Netlify DB（Postgres），Drizzle schema 作为唯一数据模型来源。

## 里程碑 2：Postgres 内容模型

建议表结构：

- `site_settings`：单例全局配置、默认 SEO、Logo、联系方式、备案信息。
- `categories`：`id`、`parent_id`、`type`（`list` / `page`）、`sort`、`show_in_nav`、SEO 字段。
- `contents`：`kind`（`article` / `page` / `gallery`）、`category_id`、标题、摘要、正文、状态、发布时间、SEO 字段。
- `content_assets`：内容与附件的多对多关系、排序和图片说明。
- `media_assets`：Blob key、原始文件名、MIME、尺寸、大小、上传时间。
- `admin_sessions`：随机 session token hash、管理员 ID、过期时间。

所有公开页面只读取 `published` 内容；后台保存草稿时不应污染前台缓存。

## 里程碑 3：Netlify Blobs + 图片交付

- 后台上传文件写入 Netlify Blobs，数据库只保存 Blob key 与元数据，不写入本地文件系统。
- 图片展示统一经过 Netlify Image CDN，按页面容器提供 `width`、`quality`、`fit` 参数。
- 删除媒体前检查 `content_assets` 引用，已被使用的资源先提示引用位置，再允许管理员确认删除。

## 里程碑 4：管理员登录与后台

- 采用数据库会话而不是 Netlify Identity：一个管理员账号、用户名+密码、实现成本最低且与现有后台路由最直接。
- 密码使用 Argon2id 或 bcrypt 哈希；登录后只下发 HttpOnly、Secure、SameSite=Lax cookie。
- 所有写入 Functions 统一校验 session，公开读接口与管理接口分离。
- 迁移现有栏目树、文章/单页编辑器、媒体库、系统设置页面，先不做多角色权限。

## 里程碑 5：Netlify Forms 与发布体验

- 联系表单保留 `data-netlify="true"` 与 `name="contact"`，生产环境提交由 Netlify Forms 接收。
- 在表单上增加 honeypot 和基础字段校验；成功后回到站内感谢状态，不依赖自建邮件服务。
- 发布成功后按内容 slug 失效相关缓存，并自动更新 sitemap。

## 交付验收清单

- 首页、栏目列表、单页、文章详情、案例图集和联系页在移动端可用。
- SEO title/description/keywords 可按页覆盖，并有系统默认值。
- 断网或 API 出错时，前台显示明确空状态，后台写入失败不丢草稿。
- Netlify Deploy Preview 可连接临时 Postgres 数据库或隔离 schema，不与生产内容混写。
