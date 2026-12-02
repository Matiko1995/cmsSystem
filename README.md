# CMS Model

当前唯一开发主线位于 [`multitenant`](./multitenant)。根目录旧 Nuxt / SQLite 原型已经移出项目。

## 新版目录

```text
multitenant/
├── apps/storefront/       # 客户网站与客户 CMS 后台
├── apps/platform/         # 平台管理后台
├── packages/core/         # CMS、鉴权、数据库与后台 UI
├── packages/template-kit/ # 模板系统
└── database/              # PostgreSQL 多租户迁移
```

新版技术栈：Next.js、Supabase Auth、PostgreSQL、Drizzle、Netlify Blobs。

## 启动新版

```bash
cd multitenant
npm run dev
```

- 客户站及客户后台：<http://localhost:3100/admin>
- 平台后台：在 `multitenant` 中运行 `npm run dev:platform`，然后访问 <http://localhost:3200/admin>

## 其他目录

- `260928_cmsModel/`：从早期 `multitenant` 拆出的历史副本，仅供参考，不是当前主线。
- `docs/`：历史迁移和产品设计资料。

# cmsSystem
