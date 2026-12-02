# 沧瀚主题与内容迁移记录

日期：2026-09-25。状态：本地代码实现；不是生产上线报告。

用户报告已自行删除旧 Netlify 部署。本轮没有删除部署、修改原仓库、推送代码、执行生产 SQL、上传云端对象、提交真实询盘或修改 DNS。

## 已实现

| 范围 | 内容 |
| --- | --- |
| 主题 | 独立 `canghan` 白名单主题，保留深蓝工业视觉、原版首页、About、实验室照片及 6 个 FAQ；响应式 React 导航。 |
| 产品 | 12 个原站产品/方案、5 个类目；新增独立详情、封面、规格、参考价格、关联产品、前后篇和询盘入口。 |
| 内容来源 | `Matiko1995/canghan` 的 `34773830af8344fcd83b7be97b54d10621e7b9f7` 快照；四个 HTML 页面、36 张图片、7 个原站字体文件。 |
| 语言 | 首版英文；保留正式路径 `/`、`/products`、`/about`、`/contact`，不输出伪中文内容。 |
| 旧链接 | 四个 `.html` 地址分别 308 到对应新地址，保留查询参数；浏览器负责保留片段锚点。 |
| 后台 | 沧瀚品牌、单语言内容编辑、产品/文章富文本、分类说明、SEO、WhatsApp、首页与 About 区块文案和图片编辑、36 张迁移图片预览。 |
| 询盘 | 产品意向预填、国家/地区、同租户产品校验；数据库落库 + Netlify Forms 镜像/重试。预览明确禁止发送。 |
| 文章 | 支持 `/articles` 和详情；原站没有文章，不虚构文章内容；发布文章后显示入口。 |

产品描述、价格、证言、合作品牌、公司时间线来自原站，并不代表已核实或获得信息聚合授权。新增详情沿用已有摘要和规格，不补造参数。参考价格显示需以报价为准。发布时间留空；预览数据的更新时间沿用来源快照时间，不充当文章发布时间。

## 代码入口

- `scripts/import-canghan.ts`：离线 HTML → 安全区块 / 产品 / 类目 / 图片清单；拒绝未支持的内容标签，避免静默丢失内容。
- `packages/core/seed/canghan.json`：只读预览与首次开通种子；不是生产数据源。
- `packages/core/seed/canghan-media.json`：来源、文件名、稳定 UUID、字节数、SHA-256、字体清单。
- `apps/storefront/components/canghan.tsx`：访客主题与安全区块渲染。
- `apps/storefront/components/block-editor.tsx`：保留模板版式的文字/图片编辑。
- `packages/core/themes.ts`、`tenant.ts`：白名单主题、精确 Host、部署租户白名单。
- `scripts/provision.ts`、`scripts/tenant-seed.ts`：维护端开通、Blobs 导入、添加/验证域名。
- `packages/core/content-media.ts`、`media-references.ts`：递归输入限额、同租户公开图片校验与共享锁。

没有搬运原站 `main.js`、浏览器 profile、截图缓存、依赖目录或维护脚本。旧脚本的表单伪成功提示不会进入 CMS。

## 本地预览

在 `multitenant` 目录执行：

```sh
npm ci
npm run dev
```

- 沧瀚前台：`http://canghan.localhost:3100/`
- 沧瀚后台：`http://canghan.localhost:3100/admin`
- 众晨回归：`http://localhost:3100/en`、`http://localhost:3100/zh`

浏览器中只读编辑不会保存。预览接口也拒绝上传/删除/写入，不能通过绕开禁用按钮写数据。需要 Node 22 或以上；生产构建的本地预览使用 `CMS_MODE=preview npm run start`。

远程**仅预览**需同时设置 `CMS_MODE=preview`、`CMS_ALLOW_PREVIEW_DEPLOY=true`、精确的 `CMS_PREVIEW_HOST`（不含协议）和 `CMS_PREVIEW_THEME=canghan`。不要将正式域名直接设为预览主机。预览保持 noindex 和空 sitemap。

## 导入与开通

```sh
npm run source:import:canghan -- /absolute/path/to/canghan --dry-run
npm run source:import:canghan -- /absolute/path/to/canghan
npm run tenant:provision -- --theme canghan --dry-run
```

第一条只读源文件；第二条重建本地种子、预览图片包和主题字体/CSS，不访问数据库。只针对当前已审来源运行，重新导入会覆盖这些生成文件，不会覆盖线上客户编辑。

第三条不需要凭据：校验种子、所有图片引用及 SHA-256，报告 12 产品、5 类目、1 个 About 单页、36 图片（9,468,463 字节）和必需环境变量；首页另存于设置表的 `home` 字段。联系/产品列表使用主题组件和数据库内容，不额外伪造同名单页。

真正开通前：完成共享数据库迁移与受限角色配置、创建 Supabase Auth 管理员，确定新的客户 UUID、测试主机及该客户 Netlify Site ID。不要使用内置预览 UUID。维护机环境变量如下，**不得放进前台环境变量、Git 或聊天消息**：

```dotenv
MIGRATION_DATABASE_URL=
MIGRATION_NETLIFY_SITE_ID=
MIGRATION_NETLIFY_TOKEN=
```

获准云端实施后，在维护机执行（占位符必须替换；本轮未执行）：

```sh
npm run tenant:provision -- --theme canghan --id <CUSTOMER_UUID> --name 沧瀚 --user <SUPABASE_AUTH_USER_UUID> --host <TEST_HOSTNAME> --confirm-site <CANGHAN_NETLIFY_SITE_ID>
```

开通过程持有同租户事务锁，拒绝覆盖已有客户/域名；上传前检查管理员存在。图片以 `tenant-<CUSTOMER_UUID>` Store 和带哈希的稳定键保存到指定客户 Netlify Site，上传仅允许新键，重试已有键时核对实际字节哈希。然后事务写入客户 Schema、成员关系、未验证域名、媒体元数据和内容。不会自动授予产品聚合协议。

失败时数据库回滚；已上传 Blob 可能留下孤立对象，不自动清空。使用相同客户 UUID 和来源文件重试可复用对象。成功开通后再次运行会拒绝覆盖，后续编辑应走 CMS，而非重新导入种子。

添加正式域名/别名不需要重建客户：

```sh
npm run tenant:provision -- add-domain --id <CUSTOMER_UUID> --host www.canghan.cn
npm run tenant:provision -- verify-domain --host www.canghan.cn
```

两条命令之间必须由管理员先添加脚本输出的 `_cms-verify` TXT 记录。域名验证不会自动修改 Cloudflare DNS、Netlify 域名绑定或 TLS。

## 数据与文件隔离

- 生产内容只查已验证 Host 对应的客户 Schema，使用已有 `cms_web` 受限角色和 RLS；不使用服务角色处理访客或管理员请求。
- 每个客户部署设置 `CMS_ALLOWED_TENANT_IDS` 为自身客户 UUID，不能把另一个站的 UUID 一起加入。
- 图片 `/api/media/<uuid>` 总是先解析租户；后台区块/Logo/封面只允许引用同租户公开 PNG/JPEG/WebP。
- 正在被 Logo、封面、首页或单页区块引用的图片不能删除；写入取共享锁，删除取更新锁。
- 预览图片在 `server-assets/canghan`，仅通过显式只读预览的受控 API 读取；不是 public 静态目录，也不接受文件路径参数。**生产图片与新上传使用 Blobs，不依赖本地持久化。**
- 字体/CSS 是主题代码资源，可以公开；客户页面内容和图片不是跨租户共享资源。
- 生产公共图片使用 Netlify Image CDN；其处理、缓存及自定义域名行为仍需 Netlify 测试部署实测。

## 下一阶段：云端验收，而非直接切域名

1. 用户确认本地视觉、英文文案、联系方式及参考价格；核对原站字体/图片/品牌素材的许可。
2. 确认共享 Supabase 项目、沧瀚 Netlify Site ID、测试域名和管理员邮箱。通过部署环境/本机安全配置凭据，不在聊天中发送密钥。
3. 在独立测试部署开通沧瀚租户，设置 `CMS_MODE=live`、`CMS_ALLOWED_TENANT_IDS`、受限数据库连接、Supabase Auth 和该站 Forms Origin。
4. 真实验证登录/退出、CRUD、上传/删除、私有附件、Image CDN、Forms 实收和双站隔离；持有真实协议后才启用类目映射、授权产品同步和审计验收。
5. 单独确认正式发布窗口，再修改 `www.canghan.cn` 网站 DNS；保留原值和可用回滚版本，不动邮箱记录，不删除新询盘/客户数据。

对应构建配置位于 `apps/storefront/netlify.toml`（仓库根目录为本项目时 base=`multitenant`）。现有 `canghan` 仍关联原静态仓库，不能仅改环境变量就自动变成新版 CMS；需要单独确认 CMS Git 仓库/部署来源和发布配置。
