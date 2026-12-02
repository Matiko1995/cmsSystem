# ZCUHMWPE / 众晨工业站模板

这是众晨客户站的专属前台模板，保留客户提供的工业视觉和 CMS 中英文内容，不是 `enterprise-standard` 的换色版本。设计来源为 `/Users/matiko/Documents/Project/260921_众晨/deploy/zhongchen`。

## 四块公共片段

```text
zhongchen-industrial/
├── header.html               公共页头：CMS Header、导航与预览提示
├── banner.html               横幅位置：首页 Hero；内页默认不重复显示首页 Hero
├── context.html              正文位置：由当前路由提供产品、文章、区块或表单
├── footer.html               公共页脚：CMS Footer、联系方式与备案信息
├── layouts/default.html      组合四块片段，只保留一个 main#main-content
├── index.html                首页入口
├── products/list.html        产品列表入口
├── products/context.html     产品详情入口
├── news/list.html            文章列表入口
├── news/context.html         文章详情入口
├── page/context.html         单页入口
├── page/block.html           应用、能力、材料、流程和图纸区块页入口
├── category/list.html        栏目列表入口
├── contact/index.html        联系页入口
└── 404.html                  未找到页面入口
```

`context` 沿用项目中对“正文 / 详情”的命名，不是全局程序状态。

这些 HTML **已经参与构建和实际渲染，不再是交付清单中的占位文件**：

`页面入口 → layouts/default.html → 四块公共片段 → 安全编译后的页面树 → React 服务端注入当前租户的数据`

## 页面如何组合

所有页面目前引用同一个默认布局：

```html
<template data-cms-include="layouts/default.html"></template>
```

默认布局内容：

```html
<template data-cms-include="header.html"></template>
<main id="main-content">
  <template data-cms-include="banner.html"></template>
  <template data-cms-include="context.html"></template>
</main>
<template data-cms-include="footer.html"></template>
```

引用路径始终相对于当前模板目录，而不是引用文件所在目录。修改一份 `header.html` 或 `footer.html`，重新构建后，所有引用页面一起更新。

如果产品详情需要独立布局，可以直接修改 `products/context.html`，而不改变其他页面。例如不使用 Banner：

```html
<template data-cms-include="header.html"></template>
<main id="main-content">
  <div class="zc-product-page">
    <template data-cms-include="context.html"></template>
  </div>
</main>
<template data-cms-include="footer.html"></template>
```

也可以新增 `layouts/product.html` 再让多个产品页面共同引用它。自定义 CSS 仍放在 `apps/storefront/public/themes/zhongchen/`，不能在 HTML 内嵌脚本或样式。

## HTML 和 CMS 的边界

片段里的 `<template data-cms-slot="header"></template>` 是运行时内容插槽，不会作为空的 `<template>` 输出给访客：

| 插槽 | 运行时来源 |
| --- | --- |
| `header` | 当前租户 `home[locale].header`、栏目导航和系统设置 |
| `banner` | 首页开头连续的 `hero` 区块；内页默认为空，可在渲染端传入内页 Banner |
| `context` | 首页其余区块，或当前路由的产品 / 文章 / 单页 / 表单 |
| `footer` | 当前租户 `home[locale].footer` 和系统设置 |

首页区块拆分不会复制、删除或重排数据库数据。若管理员把 Hero 移到正文中，原顺序仍保留，不会强制抽到页首。内页继续保留当前标题和正文设计，不自动增加重复 H1 或首屏动画。

模板文件控制公共布局、包裹结构和静态片段；CMS 控制文案、区块顺序、产品、文章、设置等数据。后台修改内容不需要重编译模板。当前后台首页编辑器编辑的是区块，尚未增加 Header/Footer 可视化结构编辑器；其动态内容仍从现有 `home.header/home.footer` 读取。要更换动态页头、产品卡片或表单内部实现，应修改受控组件 `apps/storefront/components/theme.tsx` 或相应业务组件，而不是在 HTML 执行任意代码。

`context.html` 是所有页面共用的正文插入位置；`products/context.html`、`news/context.html` 则是具体页面的组合入口，二者职责不同。

## 路由与兼容性

- `/{locale}`：首页；`/{locale}/products[/slug]`：产品列表 / 详情。
- `/{locale}/articles[/slug]`：文章列表 / 详情；目录名 `news` 不改变现有 URL。
- `/{locale}/applications`、`capability`、`material`、`process`、`quote`：已有 CMS 区块页。
- `/{locale}/contact`：联系页；`/{locale}/:slug`：已有单页；`/{locale}/category/:slug`：栏目。
- `solution/` 的组合入口作为布局扩展预留，本次没有新增解决方案数据模型或 `/solution` 路由。

`template.json` 的 `entries` 与 `partials` 会被构建器校验；SEO 和路由仍由现有 Next.js 路由适配器处理，不把 `routes.json`、`seo.json` 或 `defaults.json` 当作动态执行程序。已有 canonical、双语 alternate、元数据、JSON-LD、询盘流程和租户鉴权保持不变。

## 构建与验证

在 `multitenant/` 执行：

```sh
npm run templates:build
npm run templates:check
npm run test:templates
npm run typecheck
npm run build:storefront
```

编译产物为 `templates/.generated/zhongchen-industrial.json`。它只包含布局，不包含租户数据；无需在 Netlify 请求期间读取本地 HTML。开发模式修改 HTML 后重新运行 `templates:build`；部署构建会自动执行。不要直接编辑 `.generated/`。

3410 使用隔离快照，更新源码后需要刷新快照才能看到变化（会短暂停止本地验证服务，保留现有验证数据）：

```sh
npm run validation:stop
npm run validation:prepare
npm run validation:start
npm run verify:composition
npm run validation:verify
```

单元测试包含公共 Header 修改传播、单页自定义隔离、可选 Banner、CMS 顺序保持、租户内容不混用，以及脚本、未知插槽、重复插槽、路径越界和循环 include 拒绝。HTTP 验证检查中英文页面及沧瀚主题不变。

模板属于受信任的代码资产，不开放管理员在线上传可执行模板。客户上传仍使用 Netlify Blobs，模板复用不会共享租户内容或媒体权限，也不修改原始设计目录、生产数据库或域名配置。
