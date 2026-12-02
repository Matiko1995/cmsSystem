# PbootCMS SQLite 数据库导入

导入器读取 PbootCMS SQLite 数据库，自动识别 `ay_` 或自定义表前缀，迁移区域语言、内容模型、扩展字段、栏目树、文章/图集/单页、图片列表、自定义表单、会员组、会员及会员扩展字段、站点 SEO 配置和旧站 URL 映射。栏目原始 `scode`、`listtpl` 和 `contenttpl` 会被保留，因此原模板中的 `scode=` 筛选以及新闻、产品、案例等栏目各自的页面模板不依赖迁移后的数据库 ID 或全局默认模板。

先启动一次当前 CMS，让目标数据库完成迁移。随后执行只读预检：

```bash
npm run cms:import-pboot -- /absolute/path/to/pboot.db
```

预检会输出识别到的表和记录数量，不写入任何数据库。确认后执行：

```bash
npm run cms:import-pboot -- /absolute/path/to/pboot.db --apply
```

指定其他目标库：

```bash
npm run cms:import-pboot -- /absolute/path/to/pboot.db --target=/absolute/path/to/cms.sqlite --apply
```

写入前会在目标数据库同级的 `backups/` 下创建完整备份。所有写入处于一个 SQLite 事务中；失败时目标数据回滚，备份保留。内容通过来源表与 Pboot 内容 ID 幂等更新；非 Pboot 内容发生同名 slug 冲突时，导入内容追加原内容 ID，不覆盖现有内容。生产库执行前仍应先在副本上核对结果。

## 映射约定

- `ay_area` → `site_languages`。Pboot 默认区域映射为 CMS 主语言 `zh-CN`；常见 `en`、`tw`、`hk`、`jp/ja` 分别规范化为 `en-US`、`zh-TW`、`zh-HK`、`ja-JP`，并保留原始 `acode` 和区域域名。无法无歧义规范化的区域代码会中止导入，不静默猜测。
- `ay_model` → `content_models`，模型键保存为 `pboot_<mcode>`。
- `ay_extfield` → `content_fields`。
- `ay_content_sort` → 无限级 `categories`，保留父栏目关系。
- `ay_content_sort.acode` → `categories.source_language` 和 `category_translations`；父子关系使用 `acode + scode` 解析，不会跨区域串联。
- `ay_content` → `contents`，保留 `filename`、正文、SEO、状态、封面和发布时间；非默认区域同时写入 `content_translations`，公开 URL 使用 `/{locale}/...`，不同区域的相同 filename 不会冲突。
- `ay_content_ext` → `contents.extra_fields`；同时识别内容表中的 `ext_*` 宽表字段。
- `pics` / `picstitle` → `content_images`。
- `ay_site` → `site_settings`，导入站点标题、副标题、域名、Logo、SEO、ICP备案和版权；没有 `ay_site` 时回退读取 `ay_config`。
- `ay_form` / `ay_form_field` → `forms` / `form_fields`。
- `ay_slide`、`ay_link`、`ay_company`、`ay_message` → 对应的幻灯片、友情链接、企业资料和留言记录。
- `ay_member_comment` → `comments`，通过旧内容 ID 关联迁移后的内容，保留会员昵称、头像、父子回复、审核状态和点赞数据。
- `ay_member_group` → `member_groups`，保留分组编号、名称、积分区间和启停状态。
- `ay_member_field` → `member_fields`，保留字段名、说明、最大长度、必填、启停、排序和来源 ID。
- `ay_member` → `members`，保留账号、联系方式、头像、积分、登录记录和内置资料字段；由 `ay_member_field` 声明的动态宽表列写入 `members.profile`，注册、资料修改、后台编辑和 `{user:<字段名>}` 会继续使用这些字段；旧 `md5(md5(password))` 密码以 `pboot-md5` 标记，首次成功登录后自动升级为 PBKDF2-SHA256。
- 栏目 `scode`、内容 ID 和显式 `filename/outlink` → `legacy_routes`。

当前站点资料、企业资料、幻灯片和友情链接导入默认区域记录。栏目和内容已经按区域完整隔离；这些辅助资料的逐语言配置仍需后续扩展专用翻译存储。

## 旧 URL 与 301

导入后，服务端会把常见 PbootCMS 旧地址 301 到新路由，并保留旧列表页页码。支持的基础形式包括：

```text
/list/12.html
/list/12_3.html
/list_12/
/list_12.html
/detail/42.html
/content/42.html
/content_42.html
/index.php/list/12.html
/index.php/detail/42.html
```

栏目和内容的本地 `filename`、`outlink` 也会注册为旧地址。完整外链不会写入映射，跳转目标必须是站内绝对路径。站点曾修改过 Pboot 路由表达式时，可在 `legacy_routes` 中补充实际历史地址；无法从数据库反推出的任意正则规则不会自动猜测。

运行隔离式端到端验证：

```bash
npm run cms:verify-pboot-import
```

验证会创建包含 `cn + en` 两个区域的临时 Pboot 数据库和 CMS 数据库，执行两次导入，并检查区域语言、跨区域栏目与内容隔离、翻译 slug、模型、栏目、内容、多图、站点元数据、表单、幻灯片、友情链接、企业资料、留言、会员组、会员扩展字段及其值、媒体路径、旧 URL、幂等更新和备份，不修改当前站点数据。

当数据库位于旧站 `data/` 目录时，导入器会自动识别站点根目录；也可以用 `--site-root=/absolute/path/to/site` 显式指定。受支持的 `/static/upload/` 和 `/static/images/` 文件会复制到 `public/pboot-media/<media-key>/static/`，数据库字段和正文中的路径同步改写。媒体导入拒绝符号链接、危险扩展名、超大文件和超量目录；重复导入会备份旧媒体目录，失败时自动恢复。无需迁移文件时可传 `--skip-media`。
