# PbootCMS 模板目录导入

模板导入器把 PbootCMS 模板目录注册为当前 CMS 的数据库模板，并将可公开访问的静态资源复制到独立目录。所有 HTML 页面都会保存到模板配置的 `pages` 映射，前台可按照栏目导入的 `listtpl` / `contenttpl` 选择新闻、产品、案例、招聘和单页模板。默认只预检，不写数据库或目标目录。

## 导入步骤

先启动一次 CMS，确保目标数据库已经完成迁移。然后执行预检：

```bash
npm run cms:import-pboot-template -- /absolute/path/to/template --key=company-site
```

预检会输出识别到的首页、列表、详情和单页文件、include 数量、资源数量、跳过文件及目标路径。确认映射后执行：

```bash
npm run cms:import-pboot-template -- /absolute/path/to/template --key=company-site --apply
```

导入后立即切换站点模板：

```bash
npm run cms:import-pboot-template -- /absolute/path/to/template --key=company-site --apply --activate
```

`--key` 只能使用 2–50 位小写字母、数字和连字符。同一 key 可重复导入；每次写入前都会备份数据库和被替换的目录。

## 页面识别

导入器会自动查找常见文件名：

- 首页：`index.html`、`home.html`、`default.html`
- 列表：`list.html`、`list_article.html`、`list_news.html`
- 详情：`content.html`、`detail.html`、`content_article.html`
- 单页：`page.html`、`single.html`、`about.html`、`content_page.html`

自动识别不符合模板结构时，可显式指定相对路径：

```bash
npm run cms:import-pboot-template -- /absolute/path/to/template \
  --key=company-site \
  --home=html/index.html \
  --list=html/news/list.html \
  --detail=html/news/content.html \
  --page=html/about.html \
  --apply
```

未被选为四类页面的 HTML 文件会注册为 include，同时保留完整相对路径、去扩展名路径和不冲突的短名称。

## 文件与资源

原始允许文件保存在：

```text
templates/<key>/
```

浏览器静态资源保存在：

```text
public/pboot-assets/<key>/
```

HTML 中的 `{pboot:sitetplpath}`、`{pboot:tplpath}`、本地 `src`、`href`、`poster`、`srcset` 和行内 CSS URL 会改写为 `/pboot-assets/<key>/...`。CSS 文件中的 `url()`、`@import` 和模板路径变量也会改写。远程 URL、data URL、锚点和无法在导入目录中解析的路径保持原样。

## 安全与回滚

导入器拒绝 PHP 等服务端可执行文件、HTML 内嵌 PHP、符号链接、超过 10 MB 的单文件、超过 100 MB 或 2000 个文件的目录，以及超过 12 层的目录。其他未知扩展名会在预检报告中列为跳过，不进入目标目录。

写入前会在目标数据库同级创建：

```text
backups/pboot-template-<key>-<timestamp>/
```

其中包含一致性 SQLite 备份；覆盖已有模板时还包含原模板和原静态资源目录。数据库写入与目录交换任一步失败时，数据库事务回滚并恢复原目录，导入临时目录会被清理。

可运行隔离式回归验证：

```bash
npm run cms:verify-pboot-template
```

该命令只使用系统临时目录，验证 dry-run、导入、激活、HTML/CSS URL 改写、重复导入备份、故障回滚、PHP 拒绝和符号链接拒绝，不修改 `data/cms.sqlite`。

## 当前边界

- 导入器迁移模板文件和静态资源，不执行 PHP 或任意服务端代码。
- Pboot 标签由当前模板 DSL 解释；第三方模板中的非标准标签仍需按 [`TEMPLATE-DSL.md`](./TEMPLATE-DSL.md) 核对。
- 导入后应在首页、列表、详情和单页分别检查布局、分页、表单与交互脚本。
- `--target=/absolute/path/to/cms.sqlite` 可指定其他 SQLite 目标库；生产库操作前建议先对副本执行。
