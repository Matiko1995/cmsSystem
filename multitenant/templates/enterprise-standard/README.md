# FIELDWORK / 标准企业整站模板

状态：第一阶段可运行样板，2026-09-26。品牌、参数、联系方式、新闻和方案均是明确标记的示例，不代表众晨、沧瀚或真实企业。

## 预览

在 `multitenant/` 执行：

```sh
npm ci
npm run dev:templates
```

访问 `http://127.0.0.1:3430/zh` 或 `http://127.0.0.1:3430/en`。这是独立 Next.js 应用，不替换客户站和管理后台。仅绑定本机回环地址，拒绝未允许的 Host，不读取客户数据库或上传存储。端口固定为 3430，与预览主域和 Host 校验一致；更改端口时须同步这些配置及验收脚本。

HTML 是真实页面布局源文件，包含公共片段与受控内容绑定，不应直接双击 HTML 查看或复制到 `public`。编译后的页面树由 Next.js 服务端渲染，交互由注册组件提供。

| 页面 | 中文示例 URL | 数据 |
| --- | --- | --- |
| 首页 | `/zh` | 首页文案及推荐集合 |
| 产品列表 | `/zh/products` | 6 个示例产品，支持关键词/分类/分页 |
| 产品详情 | `/zh/products/uhmwpe-sheet` | 规格、正文、问答、关联产品 |
| 新闻列表 | `/zh/news` | 4 篇示例文章 |
| 新闻详情 | `/zh/news/selecting-wear-liners` | 作者、日期、正文、前后篇、相关推荐 |
| 方案列表 | `/zh/solution` | 3 个独立方案示例 |
| 方案详情 | `/zh/solution/conveyor-guidance` | 场景、方法、验证流程、关联产品 |
| 联系我们 | `/zh/contact` | 仅在页面内校验、不发送的演示表单 |
| 通用单页 | `/zh/page/about` | 品牌介绍示例 |
| 404 | 任意不存在的路径 | 返回 HTTP 404，而不是成功状态的空页 |

英文用 `/en` 前缀。新闻模板对应 `articles` 模型；不会修改现有客户 `/articles` URL。

## 修改模板

- `template.json`：入口文件、语言、内容模型、声明的组件与契约版本。
- `routes.json`：逻辑页面与路由/模型关系；不接受任意服务器路径。
- `seo.json`：标题分隔符、页面 Schema 类型和索引策略契约。预览安全策略强制覆盖为 `noindex,nofollow`。
- `settings.schema.json` / `defaults.json`：主色、强调色、分页大小和首页新闻/方案开关。后台字段编辑器属于下一阶段。
- `mock/en.json` / `mock/zh.json`：开发数据；不会用于客户数据库故障回退或自动导入生产。
- `partials/`：页头、页脚、导航、面包屑、分页和咨询区块。
- `assets/`：主题 CSS、原创 SVG 示意、分享图和本地字体。字体随包提供，不访问外部字体服务；授权见 `assets/fonts/OFL.txt`。

HTML / JSON / 插图 / 字体修改后执行 `npm run templates:build` 重新生成页面树及预览静态资产，再刷新浏览器。CSS 源文件由预览应用直接导入，开发模式支持热更新。`templates/.generated/` 和预览应用的 `public/template-assets/` 是可重建产物，不存放客户上传。

支持以下最小绑定，不支持表达式、循环脚本或数据库查询：

```html
<template data-cms-include="partials/header.html"></template>
<h1 data-cms-text="page.title"></h1>
<a data-cms-href="links.products">Products</a>
<img data-cms-src="entry.image" data-cms-alt="entry.imageAlt" width="800" height="700" />
<div data-cms-component="listing"></div>
<section data-cms-visible="settings.showNews">
  <div data-cms-component="home-news"></div>
</section>
```

字段、组件、标签和属性均有白名单。编译器拒绝脚本、内联事件/样式、未知绑定、危险链接、越界路径、循环 include、缺失翻译、缺失图片、错误模型及重复路由。组件新增需要代码审查与注册，不开放在线上传可执行模板。

`schemas/` 中的标准 JSON Schema 由 `packages/template-kit/contracts.ts` 生成，不应手动维护另一份不一致的校验逻辑。`settings.schema.json` 额外提供运营界面的中文字段说明。

## SEO / GEO 边界

每页服务端输出标题、摘要、canonical、双语 alternate、Open Graph / Twitter Card、按页面类型生成的 JSON-LD，并使用真实 H1、语义区域、图片说明及正文锚点。列表分页保留自身 canonical。

这些是**本地预览标签**：canonical 指向本机预览地址，不指向客户线上域名。所有页面同时发送 `X-Robots-Tag: noindex, nofollow`；robots 禁止抓取；不发布可索引 sitemap。预览模式不能被配置成公开索引。正式租户域名、站点地图、搜索平台验证与索引策略在真实数据接入阶段实现。

产品 Schema 不虚构价格、评分或库存。方案区分背景、方法与验证；文章保留明确标记的示例编辑机构和固定日期，不使用构建时间伪造更新。FAQ 仅作可见内容，不承诺富结果或 AI 引用。

联系表单仅验证格式，不持久化、不发送请求、没有 Netlify Forms 提交绑定。JavaScript 初始化前禁用表单，避免原生 GET 提交泄露字段。接入真实租户后再复用客户站 Netlify Forms 流程并验证接收，不可直接把这套演示表单当作正式询盘系统。

## 检查与构建

```sh
npm run templates:check
npm run templates:build
npm run test:templates
npm run typecheck:templates
npm run verify:templates
```

`verify:templates` 要求预览服务已在 3430 运行；验证两个语言共 41 条有效路由以及错误地址、Host 拒绝、图片、标签和表单边界。

生产模式构建预览应用前，先停止这个应用的开发进程，避免开发和构建同时写 `.next`：

```sh
npm run build:templates
npm run start --workspace=@cms/template-preview
```

构建命令仅构建本地样板，不部署 Netlify。已完成与未完成的边界见 `../../validation/TEMPLATE-VERIFICATION.md`，完整五步计划见 `../../docs/SITE_TEMPLATE_PLAN.md`。
