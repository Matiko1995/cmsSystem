# 原生 CMS 独立验证环境

采用现有 **Next.js + Supabase Auth/Postgres + Drizzle + Netlify Blobs SDK**，不接入 ContiNew，不替换后台模块，不需要 Java、Redis、Docker或任何云端密钥。

本环境用于本机验收，不是可直接公开部署的生产配置。原 Nuxt `3000`、迁移预览 `3100/3200` 和线上站点保持不变。

## 已完成的流程

独立运行环境 → 众晨/沧瀚真实登录与 Schema/RLS 隔离 → 原生产品管理：

**上传封面 → 新建草稿 → 编辑并重新读取 → 发布 → 对应前台详情与 SEO 可见 → 下架 → 软删除 → 清理解除引用的附件。**

运行的是复制到 `runtime/project/` 的原始应用和共享业务代码，不是额外编写的模拟 CMS 或跳过鉴权的测试接口。两个租户的内容来自现有迁移种子，并增加明确标记的隔离测试草稿、私有附件和询盘。

## 启动与复验

从 `multitenant` 目录执行：

```sh
npm ci
npm run validation:prepare
npm run validation:start
npm run validation:verify
```

已完成初始化后只需 `validation:start`。停止时运行：

```sh
npm run validation:stop
```

更新原始 CMS 代码后，依次运行 `validation:stop`、`validation:prepare`、`validation:start`。`prepare` 会重新生成 **验证专用代码副本和其构建缓存**，不删除测试数据库、Blobs 或正式业务目录；不要直接编辑 `runtime/project/`。

所有生命周期命令使用本地互斥锁，避免重复初始化、启动与停止互相干扰。`start` 保留已有验证内容，不覆盖租户，不重置账号密码。`verify` 只操作本地 fixture 数据，恢复临时停用的成员/租户，保留产品软删除及审计历史。

### 本机依赖

- Node.js 22+ 和已安装的项目依赖；本次使用 Node 24.19.0。
- PostgreSQL 16 二进制。macOS 默认通过 `brew --prefix postgresql@16` 查找；其他安装位置可设置 `CMS_VALIDATION_PG_BIN`。
- Go：首次编译固定版本的 Supabase Auth。v2.197.0 的工具链要求由其 `go.mod` 控制，本次自动取得 Go 1.27.0；首次准备需要网络和编译时间。
- `curl`、`tar`。下载受限时可以给准备命令传入本机 `HTTPS_PROXY`；仓库不预设代理地址，不修改系统代理。
- 数据目录由当前普通用户初始化，不使用系统已有 PostgreSQL 实例，不运行 `brew services`。

Supabase Auth 源码来源、tag 和压缩包 SHA-256 固定在 `auth-source.json`。下载校验失败会停止，不静默换版本。

## 访问入口与账号

| 用途 | 地址 | 本地测试账号 |
| --- | --- | --- |
| 众晨后台 | `http://zhongchen.localhost:3410/admin` | `zhongchen-admin@example.test` |
| 沧瀚后台 | `http://canghan.localhost:3410/admin` | `canghan-admin@example.test` |
| 主平台后台 | `http://localhost:3420/admin` | `platform-admin@example.test` |
| 众晨前台 | `http://zhongchen.localhost:3410/en` | 无需登录 |
| 沧瀚前台 | `http://canghan.localhost:3410/` | 无需登录 |

这些邮箱是合成测试账号，不发送邮件。随机密码只在 `validation/runtime/credentials.json`：客户密码分别位于 `tenantPasswords.zhongchen`、`tenantPasswords.canghan`，平台密码为 `platformPassword`。文件权限 `0600`、运行目录 `0700`，整个 `runtime/` 已加入 Git 忽略。**不要把该文件发到聊天、提交仓库或上传 Netlify。**

域名必须按表使用；`127.0.0.1:3410`、未知域名不会默认回落到某个客户。浏览器通常自动将 `.localhost` 解析至本机；无需改真实 DNS。API 验证程序使用明确的 HTTP Host，因此即使系统 DNS 不解析 `.localhost` 也可运行。

## 隔离与服务边界

| 服务 | 仅监听本机端口 | 权限/用途 |
| --- | --- | --- |
| PostgreSQL | `127.0.0.1:55446` | 独立集群、`cms_validation` 数据库 |
| Supabase Auth | `127.0.0.1:54392` | 真实官方 Auth；只能写自己的 `auth` Schema |
| Auth 路由网关 | `127.0.0.1:54391` | `/auth/v1` 路由适配，验证本地 API key；不模拟 token/user 响应 |
| Blobs 本地模拟器 | `127.0.0.1:54393` | 官方 `@netlify/blobs/server`，随机 token、按租户独立 store |
| 客户 CMS | `127.0.0.1:3410` | 原生 storefront，`cms_web`、真实 Auth 和媒体 SDK |
| 主平台 | `127.0.0.1:3420` | 原生 platform；仅此进程配置受限 `cms_sync` |

- `CMS_MODE=live`，不是只读 preview；登录、保存、上传实际落库/调用 SDK。
- 不读取项目 `.env`，不继承云端连接变量；运行参数固定本地地址和验证数据库名。
- 两个客户独立 `tenant_<UUID>` Schema，沿用正式的四份数据库迁移、RLS、成员检查与受限数据库角色。客户浏览器不会收到数据库凭据。
- 主平台管理员身份不自动具备客户 CMS 成员权限。验证中不签署授权协议，货源池保持空，`cms_sync` 不能直接读取租户表。
- 域名 `verified_at` 只在本地 fixture 中初始化；不能据此宣布真实域名或 DNS TXT 验证完成。
- 所有账号和样例都在本地新建，没有连接/复制任何云端 Supabase 用户。
- 全局 PostgreSQL 运行角色是受信任服务端组件；RLS 的租户/用户上下文由已验证的请求身份设置，不向租户分发数据库登录角色。

### Blobs 模拟器的特殊说明

应用继续调用原来的 `mediaStore()` 和 Netlify Blobs SDK，没有新增生产文件系统存储回退。**仅本地模拟器**将测试对象保存在 `runtime/blobs/`，用来验收租户 store、读写、私有附件及引用删除限制；不能视为云端 Blobs 验收。

SDK 的默认本地 server 不提供绑定地址参数。`blobs.mjs` 因此使用已固定的 `@netlify/blobs@10.7.13` 请求处理器，通过 loopback HTTP adapter 提供相同协议。该处理器是包内部接口，脚本对版本和方法存在性做强校验；升级 SDK 时必须重新验证这个适配器。**它不进入客户网站/平台的生产代码。**

## 验证结果与范围

`validation:verify` 使用真实 HTTP 登录和 Cookie，不伪造 Supabase 用户，不绕开 `requireMember()`、`requirePlatformAdmin()` 或 RLS。每次结果写入 `runtime/verification.json`；人工验收记录见 `VERIFICATION.md`。

本轮不进行：生产部署、DNS 修改、真实授权协议录入、云端图片处理、Netlify Forms 投递、真实邮件、SSO、多级角色、计费、压力测试或完整安全审计。也没有继续开发 ContiNew 的签名桥接 API。

## 下一阶段

1. 在 Netlify/Supabase **专用测试项目**复验这套原生流程，采用独立测试凭据与非正式域名。
2. 单独验收真实 Netlify Blobs、Image CDN、Forms、HTTPS Cookie 和部署级租户 allowlist。
3. 使用独立的虚构测试协议验收授权同步、撤销授权、下架与重试；不得替客户自动签署实际协议。
4. 经人工确认后，再安排众晨/沧瀚各自的生产切换。暂不替换任何后台框架或模块。
