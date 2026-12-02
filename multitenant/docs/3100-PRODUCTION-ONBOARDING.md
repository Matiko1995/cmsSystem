# 3100 CMS 生产上线清单

当前代码使用 `CMS_MODE=live`，前台通过请求的 Host 查询 `platform.tenant_domains`。没有已验证域名映射时返回 404，这是防止串站和误展示数据的安全行为。

## 需要业务方提供

1. 客户网站的正式域名，例如 `www.example.com`。
2. 该客户对应的 Supabase Auth 用户 UUID（邮箱可用于确认身份，但命令使用 UUID）。
3. 模板选择：`zhongchen-industrial` 或 `enterprise-standard`。
4. 客户站点名称及是否使用 HTTPS 部署。

## 创建客户站点

在已配置 Supabase 管理连接的环境中执行：

```bash
npm run tenant:provision -- create \
  --id <新的租户 UUID> \
  --host www.example.com \
  --name "客户名称" \
  --theme zhongchen \
  --user <Supabase Auth 用户 UUID> \
  --confirm-site <Netlify Site ID>
```

如果只给已有站点增加域名：

```bash
npm run tenant:provision -- add-domain \
  --id <租户 UUID> \
  --host www.example.com
```

命令会输出一次性 TXT 值。将其设置为：

```text
_cms-verify.www.example.com TXT <命令输出的值>
```

DNS 生效后执行：

```bash
npm run tenant:provision -- verify-domain --host www.example.com
```

最后把 3100 storefront 部署绑定到该域名并启用 TLS。验证域名只是数据库绑定校验，不会替代 DNS、部署或证书配置。

## 上线验收

```bash
curl -I https://www.example.com/robots.txt
curl -I https://www.example.com/sitemap.xml
curl -I https://www.example.com/en
```

应确认：公开页面返回 200；`robots.txt` 指向同域 sitemap；sitemap 中每个 URL 返回 200；canonical、hreflang、JSON-LD 与页面语言一致；`/admin` 要求登录；客户管理员无法访问其他租户。

询盘默认先写入当前租户 PostgreSQL。只有设置 `CMS_FORMS_ORIGIN` 且该 HTTPS endpoint 已部署时，后台“重试投递”才会显示外部投递成功；数据库保存和外部表单投递是两个独立状态。

不要把数据库密码、Supabase service-role key 或一次性 TXT 值提交到仓库。
