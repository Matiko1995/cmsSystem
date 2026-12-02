# PbootCMS 到 Nuxt 模块映射

本表按 PbootCMS `apps/admin/controller` 的实际模块整理，Nuxt 后台以 SQLite API 和 Vue 页面替代 PHP 控制器与 HTML 模板。

| PbootCMS 控制器 | Nuxt 模块 | 当前状态 |
| --- | --- | --- |
| `ContentController` | `/admin/articles`、`/admin/galleries` | SQLite CRUD |
| `ContentSortController` | `/admin/categories` | SQLite 栏目 CRUD |
| `SiteController` | `/admin/settings` | 站点品牌、SEO、模板 |
| `SlideController` | `/admin/slides` | SQLite CRUD、启用/停用、排序 |
| `LinkController` | `/admin/links` | SQLite CRUD、启用/停用、排序 |
| `MessageController` | `/admin/messages` | 提交、已读、归档、删除 |
| `FormController` | `/admin/forms` | 表单定义、字段配置、提交记录 |
| `SingleController` | `/admin/pages` | SQLite 单页 CRUD、前台渲染 |
| `CompanyController` | `/admin/company` | SQLite 企业资料与社交账号配置 |
| `LabelController` / `TagsController` | `/admin/tags` | 已发布内容标签聚合 |
| `ModelController` / `ExtFieldController` | `/admin/model-fields` | 动态模型、基础渲染类型、扩展字段定义与内容值读写 |
| `UserController` / `RoleController` | `/admin/permissions` | 多管理员、角色权限、API 强制鉴权 |
| `DatabaseController` | `/admin/database` | JSON 备份、恢复、快照 |
| `ConfigController` | `/admin/settings` | SQLite 站点配置 |
| `SyslogController` | `/admin/logs` | 持久化审计日志、筛选、分页和权限控制 |

PbootCMS 的模板标签（例如 `{pboot:sitetitle}`、`{pboot:nav}`、`{pboot:list}`）由 `PbootTemplate` 组件解析为 Nuxt 数据。内容正文和图集使用 SQLite 作为主存储，Markdown 仅用于迁移和导出。
