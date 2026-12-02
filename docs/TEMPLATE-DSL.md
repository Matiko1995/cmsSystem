# CMS 模板 DSL

模板存储在 SQLite 的 `template_configs.config` 或模板管理模块中。每套模板可分别配置 `source`（首页）、`listSource`（列表页）、`detailSource`（详情页）和 `pageSource`（单页）。渲染器只执行下列声明式语法，不执行 JavaScript、函数调用或动态文件路径。

## 变量

```html
<title>{pboot:meta_title}</title>
<h1>{content:title}</h1>
<a href="{nav:link}">{nav:name}</a>
[list:title len=30 more=...]
```

可用命名空间：`pboot`/`site`（站点设置）、`company`（企业资料）、`content`（当前内容）、`sort`（当前栏目）、`nav`（导航记录）、`list`（列表记录）、`page`（分页信息）。兼容 `{list:title}` 与 PbootCMS 常用的 `[list:title]`；字段支持点号路径，例如 `{content:author.name}`。`ext_price` 自动映射为 `ext.price`。变量会进行 HTML 转义，支持 `len`、`lencn`、`more`、`drophtml` 和日期 `style=Y-m-d` 修饰。经过服务端净化的 `{content:body}` / `{content:content}` 保留正文 HTML。

## 循环

```html
{pboot:nav}<a href="{nav:link}">{nav:name}</a>{/pboot:nav}
{pboot:list}<article><h2>{list:title}</h2></article>{/pboot:list}
{pboot:list scode=2 num=10 order=date}<article><h2>[list:title]</h2></article>{/pboot:list}
```

循环数据由 Nuxt 页面从数据库查询后传入，模板不能自行访问数据库。渲染器支持 `scode`、`start`、`num`、`order=date`、`istop`、`isrecommend` 和 `isheadline` 参数。

此外支持栏目、标签、搜索、相关内容、上下篇和多图循环：

```html
{pboot:sort}[sort:name]{/pboot:sort}
{pboot:tags}<a href="[tags:link]">[tags:name]</a>{/pboot:tags}
{pboot:search}[search:title]{/pboot:search}
{pboot:likelist num=4}[likelist:title]{/pboot:likelist}
{pboot:precontent}[precontent:title]{/pboot:precontent}
{pboot:nextcontent}[nextcontent:title]{/pboot:nextcontent}
{pboot:pics}<img src="[pics:id]" alt="[pics:alt]">{/pboot:pics}
```

`{pboot:position}` 和 `{pboot:position separator='>'}` 生成当前位置链接。分页支持 `{page:bar}` / `{pboot:pagebar}`，以及官方 `{page:index}`、`{page:pre}`、`{page:numbar}`、`{page:next}`、`{page:last}`、`{page:rows}`。`{pboot:form fcode=1}` 返回对应公开表单的提交地址，`{pboot:msgaction}` 映射到留言 API。

## 条件

```html
{pboot:if site.logo}<img src="{pboot:logo}">{pboot:else}<span>企业站点</span>{/pboot:if}
{pboot:if content.draft == 0}已发布{/pboot:if}
```

支持存在判断和 `==`、`!=`、`>`、`<`、`>=`、`<=` 比较，兼容 `{pboot:if}`、`{pboot:2if}`、`{else}`、`{2else}` 及嵌套条件。表达式只能引用字段路径和字面量。

## Include

```html
{pboot:include header}
{pboot:include footer}
```

include 名称必须来自服务器传入的白名单映射，未知名称渲染为空，不能读取任意文件。

## 扩展约定

分页信息由 `page.current`、`page.total`、`page.prev`、`page.next` 和 `page.links` 提供；企业模板可通过 `template_configs` 保存自己的 HTML 和样式配置。图片字段建议保存 Cloudflare Images 的 delivery URL 或 image ID，由 `CfImage` 组件负责生成最终地址。
