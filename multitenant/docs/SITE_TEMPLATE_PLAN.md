# 整站模板系统实施计划

日期：2026-09-26  
状态：第一阶段标准模板包与独立本地预览已实现；真实租户数据、后台装修与正式发布仍按后续阶段推进。当前实现和验收边界见 `../validation/TEMPLATE-VERIFICATION.md`。

## 1. 目标与边界

将 CMS 从“首页区块 + 分散的内页组件”升级为“完整建站模板包 + 内容管理 + 租户独立配置”。模板开发者维护页面布局，运营人员在后台管理产品、新闻、解决方案和站点配置，不必修改代码即可完成日常内容更新。

本次以 `multitenant/` 下的 Next.js 多租户实现为基础，保留 Supabase/Postgres、RLS、Netlify 运行环境、Blobs 上传和现有 Element Plus 客户后台。不回到根目录旧 Nuxt/SQLite 原型，不扩展旧 Pboot 标签语法，不引入 ContiNew，也不再次更换框架。

当前已有产品、文章、单页及对应前台路由，并不是完全没有内页。主要缺口是：内页布局分散在 React 组件中；主题注册是固定配置；缺少完整模板包规范、独立解决方案模型及模板预览发布流程。

本方案不授权自动修改生产数据库、DNS、部署配置或已有客户内容。第一阶段在独立本地应用中验证，不替换现有客户主题。

## 2. 目录规范

规划目录如下，保留用户指定的 `context.html` 作为详情模板文件名；它不是公开 URL 的一部分。

```text
multitenant/templates/
├── schemas/
│   ├── template.schema.json
│   ├── routes.schema.json
│   ├── seo.schema.json
│   └── settings.schema.json
├── enterprise-standard/
│   ├── template.json
│   ├── routes.json
│   ├── seo.json
│   ├── settings.schema.json
│   ├── defaults.json
│   ├── preview.webp
│   ├── index.html
│   ├── products/
│   │   ├── list.html
│   │   └── context.html
│   ├── news/
│   │   ├── list.html
│   │   └── context.html
│   ├── solution/
│   │   ├── list.html
│   │   └── context.html
│   ├── contact/
│   │   └── index.html
│   ├── page/
│   │   └── context.html
│   ├── 404.html
│   ├── partials/
│   │   ├── header.html
│   │   ├── footer.html
│   │   ├── navigation.html
│   │   ├── breadcrumbs.html
│   │   └── pagination.html
│   ├── assets/
│   │   ├── css/
│   │   │   ├── tokens.css
│   │   │   ├── site.css
│   │   │   └── responsive.css
│   │   └── images/
│   ├── mock/
│   │   ├── en.json
│   │   └── zh.json
│   └── README.md
├── zhongchen/
└── canghan/
```

- `enterprise-standard`：第一套完整标准企业站模板，不是只有首页的示例。
- `zhongchen`、`canghan`：后续适配的品牌模板包，使用同一规范，保留各自设计与语言能力。
- `page/context.html`：通用单页，供“关于我们”等栏目使用；确有特殊布局时再增加专用模板。
- `assets`：随版本发布的主题样式和装饰素材；客户上传的 Logo、产品图、附件仍存入 Blobs。
- `mock`：仅用于开发和明确标记的演示预览，不在生产数据库失败时自动回退，也不覆盖客户数据。
- 首版共享渲染组件与契约，不引入复杂的多层模板继承、任意模板上传执行或拖拽页面设计器。

## 3. 八类页面职责

| 模板 | 页面职责 | CMS 数据来源 |
| --- | --- | --- |
| `index.html` | 品牌首屏、产品推荐、解决方案、新闻、询盘入口 | 站点配置、首页区块、已发布推荐内容 |
| `products/list.html` | 分类导航、关键词筛选、产品图文列表、分页 | `products`、产品栏目 |
| `products/context.html` | 产品图库、简介、参数、富文本、附件、关联方案、询盘 | 单个产品及同租户关联内容 |
| `news/list.html` | 新闻分类、摘要、封面、日期、分页 | 现有 `articles`、新闻栏目 |
| `news/context.html` | 标题、日期、正文、上一篇/下一篇、相关内容 | 单篇文章及同租户已发布文章 |
| `solution/list.html` | 按行业或应用场景展示方案 | 新增 `solutions`、解决方案栏目 |
| `solution/context.html` | 背景/挑战、方案、成果、关联产品、咨询入口 | 单个解决方案及同租户关联产品 |
| `contact/index.html` | 联系方式、地址、联系表单、提交反馈 | 站点配置、现有 Netlify Forms 集成 |

通用要求：桌面和移动端布局、多级导航、面包屑、空列表、无封面、长标题、404、当前栏目高亮、逐页 SEO 和可键盘操作的交互。列表必须使用数据库分页和稳定排序，不能长期依靠下载完整集合后在浏览器切片。

## 4. 模板与框架分工

HTML 文件是实际的模板源文件，不是为满足目录要求放置的占位文件，也不是丢进 `public` 后独立运行的静态站。

规划处理链：

```text
HTML + 配置 → 构建期校验/编译 → 受控模板树与注册表
域名 → 已验证租户 → 路由/语言 → 该租户已发布内容 → Next.js 服务端渲染
```

基于现有 `ThemeTree` 和 HTML 导入经验实现小范围、受控的绑定机制，首版只提供共享片段、文本/安全属性绑定、命名区块和注册组件，不实现任意 JavaScript 表达式、SQL、模板脚本或通用编程语言。

以下是初始设计示意。第一阶段已实现受控 `data-cms-*` 绑定，准确的字段与组件名称以 `../templates/enterprise-standard/README.md` 和契约校验器为准：

```html
<h1 data-cms-text="page.title">产品中心</h1>
<div data-cms-component="listing"></div>
<div data-cms-component="pagination"></div>
```

- 编译器只识别白名单字段和组件；组件接受服务端已经按租户、语言、发布状态整理的数据。
- Header、Footer 等片段在构建期解析；拒绝路径穿越、循环引用、缺失模板、重复路由和未知组件。
- 不允许运营人员上传并执行脚本；交互由经过代码审查的框架组件实现，如产品图库、移动导航、联系表单。
- 文本默认转义；富文本继续走现有服务端清洗和租户资源校验。主题样式不允许从用户富文本注入。
- 页面标题、description、keywords、canonical、结构化数据等由统一 SEO 适配层生成，避免每个 HTML 文件各自实现一套。
- 模板代码升级仍需要构建发布；后台修改内容、颜色、导航等配置不要求重新编写模板。

## 5. 配置契约

| 文件 | 职责 | 不应包含 |
| --- | --- | --- |
| `template.json` | 模板 ID、名称、版本、渲染契约版本、支持语言、页面入口、内容模型、注册组件 | 数据库凭据、客户账号、域名所有权配置 |
| `routes.json` | 公开 URL 到逻辑页面/内容模型的映射、语言策略、明确的历史 URL 兼容规则 | 任意 SQL、任意服务器文件路径 |
| `seo.json` | 各逻辑页面的标题规则、索引默认策略、结构化数据类型及字段映射 | 写死的客户域名、虚构评分、任意脚本或 JSON-LD 注入 |
| `settings.schema.json` | 后台“网站装修”字段定义、分组、类型、校验、允许值 | 不受控的 JS/CSS 执行入口 |
| `defaults.json` | 主题色、间距、通用展示开关等中性默认值 | 客户真实文案、联系方式、密钥 |
| `mock/*.json` | 开发预览内容 | 生产兜底数据、敏感客户信息 |

`template.json` 的初版结构草案：

```json
{
  "id": "enterprise-standard",
  "name": "标准企业外贸站",
  "version": "1.0.0",
  "rendererContract": 1,
  "locales": ["en", "zh"],
  "models": ["products", "articles", "solutions", "pages"],
  "entries": {
    "home": "index.html",
    "productList": "products/list.html",
    "productDetail": "products/context.html",
    "newsList": "news/list.html",
    "newsDetail": "news/context.html",
    "solutionList": "solution/list.html",
    "solutionDetail": "solution/context.html",
    "contact": "contact/index.html",
    "pageDetail": "page/context.html",
    "notFound": "404.html"
  },
  "components": ["navigation", "language-switch", "breadcrumbs", "home-products", "home-news", "home-solutions", "filters", "listing", "pagination", "specifications", "content-sections", "article-meta", "related-products", "related-news", "related-solutions", "adjacent-links", "inquiry-form", "faq"],
  "routes": "routes.json",
  "seo": "seo.json",
  "settingsSchema": "settings.schema.json",
  "defaults": "defaults.json"
}
```

### URL 与数据兼容

- 众晨保留 `/en`、`/zh` 前缀；沧瀚保留英文站的无前缀 URL，不强行统一客户站地址。
- `news/*.html` 对应现有 `articles` 内容模型，不为文件名重命名或删除文章数据表。
- 既有众晨 `/en/articles`、`/zh/articles` 及详情 URL 默认保持不变。新站可以使用 `/news`；确需改旧站地址时，另行审核单向重定向、canonical 和 sitemap，不静默改链。
- `solution/*.html` 对应新增 `solutions` 模型；公开目录可采用 `/solution`，与已有单页 slug 冲突时须在发布前处理。
- 栏目只保存注册过的逻辑模板标识，不允许提交任意磁盘路径。栏目类型与内容模型分开表达：列表/单页决定行为，产品/新闻/方案决定内容来源。
- 系统保留路径如 `/admin`、`/api` 不允许被模板路由覆盖。未知域名或未绑定主题不得回退到另一客户。

## 6. 数据、后台与租户边界

### 内容扩展

新增独立 `solutions` 模型，复用标题、slug、封面、摘要、正文、SEO、语言、草稿/发布和版本控制能力，再增加行业/场景、挑战、方案、成果、关联产品字段。行业成果必须来源于真实材料，不根据模板虚构。

栏目扩展内容模型标识、列表模板标识和详情模板标识；迁移现有栏目时保持原行为，混合历史栏目不得未经确认就改成单一产品栏目。关联产品、栏目、媒体、附件均验证所属租户；方案删除和产品下架后要明确处理关联展示。

### 客户后台

- 内容管理：产品、新闻、解决方案、单页；沿用已完成的列表/编辑分离和文档式编辑器。
- 网站装修：模板概览、品牌/颜色、首页区块、导航、页脚、栏目模板配置，不与文章正文编辑混在一起。
- 预览发布：保存配置草稿 → 当前租户鉴权预览 → 发布 → 查看版本 → 回滚。明确区分“内容发布”和“装修配置发布”。
- 兼容检查：显示模板所需栏目、缺失图片、未配置联系方式和 SEO 等问题，禁止带着无效路由或缺失必需模板发布。

### 存储与权限

- 模板源文件随代码版本发布；客户业务内容、模板绑定、配置及发布记录保存在各自 Schema。平台只维护必要的租户/域名/可用模板元信息。
- 草稿配置与公开发布快照分开存储并设独立读权限，不能把草稿塞进访客可读取的系统设置记录。预览需租户权限校验，并设置 `no-store`、`noindex`，避免进入公共缓存。
- 继续使用受限运行角色、服务端事务租户上下文、Schema 授权与 RLS 的组合；新增表必须同步增加授权与隔离测试，不能仅靠前端隐藏或 Schema 命名隔离。
- 共享模板样式等无客户信息的资产可以复用；客户媒体、上传路径和资源引用按租户隔离。公开图片本来可被互联网访问；真正保密的附件必须走私有鉴权下载，不能混入公开 Image CDN。
- 数据/页面缓存键包含租户、语言、模板发布版本及查询条件；发布失效仅影响当前租户，鉴权预览不复用访客缓存。
- 联系表单保留 Netlify Forms 的构建期表单声明/识别流程，并验证实际部署后的接收、反馈和租户归属，不能只做一个视觉上可提交的表单。
- 模板发布/回滚增加可追溯记录。回滚仅切换兼容的布局和配置版本，不删除或倒退客户产品、新闻等内容。
- 主平台聚合仍只读取已授权的产品字段，不能因为新增方案或模板系统扩大抓取权限。

## 7. SEO / GEO 专项规范

这里的 GEO 指生成式搜索优化（Generative Engine Optimization），不是地理位置标签。SEO/GEO 从第一阶段就纳入模板契约、内容字段和验收，不在页面完成后才补几个 meta 标签。第一阶段已经输出本地预览元数据与 JSON-LD；正式租户 canonical、sitemap、后台编辑和搜索平台接入仍待实现，不得把样板禁止索引策略当作生产 SEO 策略。

Google 当前指南没有要求为生成式搜索添加特殊标签、特殊 Schema 或 `llms.txt`。这些不能作为排名或 AI 引用保证；首版优先做好可访问的真实内容、技术结构和用户体验。其他服务有明确消费需求时，再单独评估 `llms.txt`，不把它作为上线门槛。[S1][S2]

### 7.1 页面标签与统一输出

由框架统一生成元数据，HTML 模板声明语义和数据绑定，不重复写死 `<head>`。自动生成的标题/摘要允许按语言覆盖；索引安全策略不能被普通页面字段绕过。

| 项目 | 实施要求 |
| --- | --- |
| 标题与摘要 | 每个主要内容页有对应语言的 `title`、`meta description`；默认按页面内容生成，支持人工编辑和预览，不把全站名称复制成每页标题 |
| 规范链接 | 输出单一、绝对 HTTPS `rel="canonical"`；来源是已验证的租户主域名和规范路由，不信任任意 Host 或用户输入 |
| 多语言 | 正确的 `html lang`；实际存在、已发布且互为译文的页面输出双向 `hreflang`，包含自身；有明确默认落地页时才设置 `x-default` |
| 索引指令 | 区分公开内容、搜索/筛选页、草稿、预览和后台；统一处理 robots meta 与 `X-Robots-Tag`，避免意外限制应公开内容的摘要 |
| 分享信息 | 独立配置 Open Graph / Twitter Card 标题、摘要、公开封面及替代文本；图片和 URL 必须属于正确租户，不能泄露私有附件 |
| 页面语义 | 模板约定清晰的主标题与有序章节，采用适用的 `main`、`article`、`nav`、`time`、表格表头等语义；不把单一 H1 约定宣传成排名保证 |
| 图片 | 有意义的产品图提供准确 `alt`，装饰图用空替代文本；设置尺寸、响应式图片，并避免首屏主图一律懒加载 |

众晨真实双语页面各自保留同语言 canonical，不统一指向英文首页；沧瀚未提供中文内容时不生成虚假的中文 alternate。`keywords` 保留兼容字段即可，Google 不使用该 meta 标签进行索引或排名，不做关键词堆砌。[S3][S4][S5]

### 7.2 按页面类型输出结构化数据

统一使用经过类型校验和安全序列化的 JSON-LD。只取已发布、页面可见且已核实的 CMS 字段；后台不开放任意脚本编辑。组织实体的 `@id` 基于本租户主域名，不能把众晨、沧瀚和主平台描述成同一家公司。[S6]

| 页面 | 拟采用的 Schema 类型 | 数据约束 |
| --- | --- | --- |
| 首页 | `Organization`、`WebSite` | 企业名称、Logo、域名、联系方式及经核实的官方资料链接 |
| 产品列表 | `CollectionPage`、`ItemList`、适用的 `BreadcrumbList` | 当前页真实产品及位置，不把列表冒充单个产品 |
| 产品详情 | `Product`、`BreadcrumbList` | 名称、图片、型号、材料、规格；品牌/制造商关系按实际情况填写 |
| 新闻列表 | `CollectionPage`、`ItemList`、`BreadcrumbList` | 可见新闻条目及真实链接 |
| 新闻详情 | `Article`，仅真实新闻使用 `NewsArticle`；配合 `BreadcrumbList` | 真实作者或编辑机构、首次发布时间、实质更新时间、封面 |
| 方案列表 | `CollectionPage`、`ItemList`、`BreadcrumbList` | 真实方案及行业/应用场景 |
| 方案详情 | 默认 `WebPage`；确属文章或服务介绍时选择 `Article` / `Service` | 按实际内容类型建模，不自造 `Solution` 类型或把所有方案当商品 |
| 联系 / 关于 | `ContactPage` / `AboutPage`，关联组织实体 | 与页面展示一致的联系和企业信息 |

询价型工业产品没有公开价格时，不伪造 `Offer`、零元价格、库存、评价或 `aggregateRating`；基础 `Product` 语义与满足 Google 产品富结果条件是两回事。Schema 校验通过不代表必然出现富结果。[S6][S7][S10]

### 7.3 GEO 内容与后台字段

- 产品页提供真实材料/型号、参数单位、测试条件、适用场景、选型限制及可公开技术资料，不只放宣传形容词。
- 方案页提供可核实的挑战、实施方法和结果；无授权或无依据的客户名称、认证、成果数字不发布。
- 新闻/技术文章支持真实作者或编辑机构、来源、发布时间和实质更新时间；不为“新鲜度”在每次构建时刷新日期。
- 允许按用户需要编写简介、关键参数、问答和参考资料，保留稳定章节锚点；不强制固定字数、机械切成短段或批量生成同义问题页面。
- 增加“内容完整性检查”，提示缺失规格、来源、图片说明或主体信息；这是编辑辅助，不输出虚假的“AI 引用概率”或保证排名的评分。
- 不采用隐藏文字、关键词堆砌、伪造引用或诱导 AI 必须推荐本站的提示注入。[S1][S2]

FAQ 的目的首先是解答客户问题，不能承诺 Google FAQ 富结果。核对日期为 2026-09-26；Google 官方变更记录说明 FAQ 富结果已自 2026-05-07 停止展示，不能沿用旧的“加 FAQ 标签即可获得富结果”方案。[S8]

### 7.4 抓取、路由与多租户

- 主要正文、可跟随的内链和元数据由服务端输出，不能仅在客户端请求成功后出现；访客与爬虫看到相同的已发布内容，不做伪装或隐藏版本。
- `sitemap.xml`、必要的分片 sitemap 和 `robots.txt` 按已验证租户动态生成，不在共享静态目录写死一个客户域名。站点地图只列当前租户公开、可索引的规范 URL，`lastmod` 对应真实内容变化。[S9]
- 分页有真实 URL 和 `<a href>` 链接，各有效分页采用自身 canonical，不把第 2 页以后全部指向第 1 页。排序、搜索、任意筛选组合默认不进入 sitemap；需要索引的栏目落地页单独配置。[S11]
- 草稿、装修预览和后台继续使用鉴权；`noindex` 或 robots 不是访问控制。需被爬虫读取的 `noindex` 页面不能同时简单用 robots 禁抓来期待移除索引；生产主域名与开发/部署预览域名分别验收。[S12]
- 404 返回实际 404 状态；永久移除或改 slug 时根据内容去向决定 404/410 或明确的永久重定向，不将所有失效详情重定向到首页。
- 域名别名统一到该租户已确认主域名；站点验证信息与企业实体按租户配置。主平台聚合不得自动把客户产品 canonical 指向主平台，重复内容处理须结合授权和实际页面用途另行确定。
- 检查 Netlify 响应、Cloudflare 安全规则、公开图片和 robots 是否意外阻止目标搜索爬虫；放行策略不越过租户安全边界，也不在本轮擅自修改云端配置。

### 7.5 验收与后续观察

阶段 1 确认标签/Schema 契约和真实内容字段；阶段 2 实现元数据、JSON-LD、站点地图及抓取策略；阶段 3 提供逐页 SEO 编辑、预览和校验；阶段 4 做旧链接和多语言迁移核对；阶段 5 输出双租户自动检查报告。

技术验收检查响应 HTML、标签唯一性、语言回链、结构化数据与可见内容一致性、分页 URL、重定向、HTTP 状态、草稿排除及跨租户泄露。支持的富结果类型使用 Rich Results Test，其他语义类型使用 Schema 校验；没有富结果支持不等于页面错误。上线后经授权接入 Google Search Console / Bing Webmaster Tools，观察各租户可获得的索引、搜索、AI 引用及询盘转化数据；不把排名、收录或 AI 引用作为可承诺的交付结果。[S1][S2][S6]

## 8. 五步实施顺序

| 阶段 | 交付内容 | 阶段验收 |
| --- | --- | --- |
| 1. 完整模板样板 | 定稿目录、SEO/GEO 契约与配置校验规则；完成八个指定 HTML 页面、共享片段、通用单页和 404；提供有真实感的双语开发数据及可跳转预览 | 先看到完整网站而不是空文件；产品/新闻/方案列表可进入对应详情；桌面/移动端均可使用 |
| 2. 渲染与数据接入 | 构建期校验/编译、模板注册表、统一路由/元数据/JSON-LD/sitemap；新增方案模型与迁移/API；接入真实内容、稳定排序与数据库分页 | 八类页面使用租户数据库内容；错误模板构建失败；草稿不公开；模型/媒体跨租户引用被拒绝 |
| 3. 后台建站流程 | 方案列表/编辑、栏目模板映射、网站装修、逐页 SEO 与内容完整性检查、鉴权预览、配置草稿/发布/回滚 | 运营人员可从后台新增产品/新闻/方案并在前台验证；未发布配置不影响访客；回滚不丢内容 |
| 4. 两个客户适配 | 先众晨，再沧瀚；按同一契约迁移现有品牌模板、首页区块及内页，维护 URL 与内容映射清单 | 各自域名显示各自主题和内容；不相互复制素材；已有链接与语言能力保留；不自动覆盖真实客户数据 |
| 5. 回归与交付 | 双租户隔离、内容 CRUD、分页、SEO/GEO 技术检查、表单、资源、响应式、构建及迁移回归；输出操作与模板开发文档 | 本地验收可复现；生产切换单独列清单，待确认环境和发布授权后执行 |

第一步的交付单位是一套完整、可审阅的整站样板，不先做数周不可见的后端改造。第一步使用开发数据，第二步再逐页替换成真实内容源；两者状态明确展示。

## 9. 最终验收清单

- [x] 用户指定的八个 HTML 模板均存在并实际参与独立样板渲染，没有仅用于展示目录的空壳文件；当前数据为明确标记的示例。
- [ ] 产品、新闻、方案分别有列表与详情；后台保存、发布、下架后对应前台正确变化。
- [ ] 修改模板布局不需要改写业务查询或域名解析；新增模板按契约注册，而非继续堆分支。
- [ ] 众晨管理员无法读取/修改沧瀚内容、配置、草稿预览和私有附件，反向亦然；未知 Host 失败关闭。
- [ ] 公共缓存、媒体引用、关联产品、栏目模板映射和数据库迁移均有隔离验证。
- [ ] 原有产品/文章/单页地址有效；无重复 canonical、错误语言链接或未发布内容进入 sitemap。
- [ ] 八类页面的标题、摘要、canonical、语义结构和适用 JSON-LD 实际输出；与可见内容一致，无虚构报价、评分或来源。
- [ ] 双语页面有正确互链；单语言站不伪造翻译；分页 canonical、状态码、改址重定向和租户级 sitemap/robots 通过检查。
- [ ] 草稿、预览、私有资源不进入可索引页面、分享标签或结构化数据；SEO 配置不能绕过鉴权和租户隔离。
- [ ] GEO 内容字段可编辑并经人工核实；无隐藏 AI 指令、关键词堆砌或以 FAQ/llms.txt 承诺排名的功能。
- [ ] 列表支持真实分页，筛选状态可分享；空数据、非法页码、缺失图片和不存在的 slug 有合理反馈。
- [ ] 联系表单完成真实接收验证；错误和重复提交提示清晰，租户归属不依赖访客任意填写的字段。
- [ ] 配置发布可审计、可回滚；切换模板不会清空已有内容，模板版本不兼容时明确阻止操作。
- [ ] 移动端、键盘操作、富文本表格/图片、长标题和减少动效偏好经过检查；生产构建通过。

## 10. 首版不纳入

任意模板 ZIP 在线执行、完整可视化拖拽建站器、模板交易市场、插件市场、多用户复杂权限和协同编辑均不纳入首版。优先把“完整页面体系、配置契约、内容发布、租户隔离和模板可维护性”做好。

## 11. SEO / GEO 官方依据

核对日期：2026-09-26。以下用于解释设计约束，不表示平台已完成对应实现；搜索功能和要求变化时，上线前再次核对。

- [S1] Google：Optimizing your website for generative AI features on Google Search。`https://developers.google.com/search/docs/fundamentals/ai-optimization-guide`
- [S2] Bing：Webmaster Guidelines。`https://www.bing.com/webmasters/help/bing-webmaster-guidelines-30fba23a`
- [S3] Google：Meta tags and attributes that Google supports。`https://developers.google.com/search/docs/crawling-indexing/special-tags`
- [S4] Google：Localized versions of your pages。`https://developers.google.com/search/docs/specialty/international/localized-versions`
- [S5] Google：How to specify a canonical URL。`https://developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls`
- [S6] Google：General structured data guidelines。`https://developers.google.com/search/docs/appearance/structured-data/sd-policies`
- [S7] Google：Product snippet structured data。`https://developers.google.com/search/docs/appearance/structured-data/product-snippet`
- [S8] Google：Documentation updates，2026-05-08 与 2026-06-15 的 FAQ 富结果变更。`https://developers.google.com/search/updates`
- [S9] Google：Build and submit a sitemap。`https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap`
- [S10] Schema.org：WebPage 类型及子类型。`https://schema.org/WebPage`
- [S11] Google：Pagination best practices。`https://developers.google.com/search/docs/specialty/ecommerce/pagination-and-incremental-page-loading`
- [S12] Google：Robots.txt introduction。`https://developers.google.com/search/docs/crawling-indexing/robots/intro`
