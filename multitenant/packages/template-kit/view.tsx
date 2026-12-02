import { createElement, Fragment, type CSSProperties, type ReactNode } from 'react'
import type { ComponentName, Entry, TemplateNode, TemplatePackage } from './contracts'
import { binding, contextEntryUrl, listUrl, type PageContext } from './model'
import { Navigation } from './navigation'

function dateLabel(value: string, locale: string) {
  return new Intl.DateTimeFormat(locale === 'zh' ? 'zh-CN' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(`${value}T00:00:00Z`))
}

function ProductCards({ entries, context }: { entries: Entry[]; context: PageContext }) {
  const Heading = context.pageId === 'productList' ? 'h2' : 'h3'
  return <div className="product-grid">{entries.map(entry => <a className="product-card" href={contextEntryUrl(context, 'products', entry.slug)} key={entry.slug}><div className="product-card__visual"><span className="product-code">{entry.code}</span><img src={entry.image} alt={entry.imageAlt} width={800} height={700} loading="lazy" /><span className="card-arrow" aria-hidden="true">↗</span></div><div className="product-card__body"><span className="category-label">{entry.categoryLabel}</span><Heading>{entry.title}</Heading><p>{entry.summary}</p></div></a>)}</div>
}

function NewsCards({ entries, context }: { entries: Entry[]; context: PageContext }) {
  const Heading = context.pageId === 'newsList' ? 'h2' : 'h3'
  return <div className="news-grid">{entries.map((entry, index) => <a className="news-card" href={contextEntryUrl(context, 'articles', entry.slug)} key={entry.slug}><figure><img src={entry.image} alt={entry.imageAlt} width={800} height={500} loading="lazy" /><span className="news-index">{String(index + 1).padStart(2, '0')}</span></figure><div className="news-card__meta"><span>{entry.categoryLabel}</span><time dateTime={entry.date}>{dateLabel(entry.date, context.locale)}</time></div><Heading>{entry.title}</Heading><p>{entry.summary}</p><span className="text-link">{context.copy.readArticle}<span aria-hidden="true">↗</span></span></a>)}</div>
}

function SolutionCards({ entries, context }: { entries: Entry[]; context: PageContext }) {
  const Heading = context.pageId === 'solutionList' ? 'h2' : 'h3'
  return <div className="solution-grid">{entries.map((entry, index) => <a className="solution-card" href={contextEntryUrl(context, 'solutions', entry.slug)} key={entry.slug}><figure><img src={entry.image} alt={entry.imageAlt} width={800} height={700} loading="lazy" /></figure><div><span className="eyebrow">{String(index + 1).padStart(2, '0')} / {entry.categoryLabel}</span><Heading>{entry.title}</Heading><p>{entry.summary}</p><span className="text-link">{context.copy.viewSolution}<span aria-hidden="true">↗</span></span></div></a>)}</div>
}

function Breadcrumbs({ context }: { context: PageContext }) {
  const collection = context.model === 'articles' ? 'news' : context.model
  return <nav className="breadcrumbs" aria-label={context.copy.breadcrumb}><ol><li><a href={context.links.home}>{context.copy.home}</a></li>{context.entry && collection && collection !== 'pages' && <li><a href={context.links[collection]}>{context.copy[collection]}</a></li>}<li aria-current="page">{context.page.title}</li></ol></nav>
}

function Filters({ context }: { context: PageContext }) {
  const categories = [...new Map(context.allEntries.map(entry => [entry.category, entry.categoryLabel])).entries()]
  return <><div className="filter-categories"><h2>{context.copy.categories}</h2><ul><li><a href={listUrl(context, { category: '', page: 1 })} aria-current={!context.category ? 'true' : undefined}>{context.copy.all}<span>{context.allEntries.length}</span></a></li>{categories.map(([category, label]) => <li key={category}><a href={listUrl(context, { category, page: 1 })} aria-current={context.category === category ? 'true' : undefined}>{label}<span>{context.allEntries.filter(entry => entry.category === category).length}</span></a></li>)}</ul></div><form className="search-form" action={context.pathname} method="get"><label htmlFor="catalog-search">{context.copy.search}</label><div><input id="catalog-search" name="q" defaultValue={context.query} placeholder={context.copy.searchPlaceholder} maxLength={100} type="search" />{context.category && <input type="hidden" name="category" value={context.category} />}<button type="submit" aria-label={context.copy.search}>→</button></div></form>{(context.query || context.category) && <a className="clear-filters" href={context.pathname}>{context.copy.clearFilters} ×</a>}</>
}

function Pagination({ context }: { context: PageContext }) {
  if (context.totalPages < 2) return null
  return <nav className="pagination" aria-label={context.copy.pagination}>{context.pageNumber > 1 ? <a href={listUrl(context, { page: context.pageNumber - 1 })}>← {context.copy.previous}</a> : <span aria-disabled="true">← {context.copy.previous}</span>}<div>{Array.from({ length: context.totalPages }, (_, index) => index + 1).map(page => <a key={page} href={listUrl(context, { page })} aria-current={page === context.pageNumber ? 'page' : undefined} aria-label={`${context.copy.page} ${page}`}>{page}</a>)}</div>{context.pageNumber < context.totalPages ? <a href={listUrl(context, { page: context.pageNumber + 1 })}>{context.copy.next} →</a> : <span aria-disabled="true">{context.copy.next} →</span>}</nav>
}

function renderComponent(name: ComponentName, context: PageContext, settings: TemplatePackage['settings'], inquiryForm?: ReactNode): ReactNode {
  const { copy, entry, site } = context
  switch (name) {
    case 'navigation': return <Navigation menu={copy.menu} closeMenu={copy.closeMenu} items={(['home', 'products', 'solutions', 'news', 'about'] as const).filter(key => key !== 'solutions' || (settings.showSolutions && site.solutions.length > 0)).map(key => ({ href: context.links[key], label: copy[key], active: key === 'home' ? context.pageId === 'home' : context.pathname.startsWith(context.links[key]) }))} />
    case 'language-switch': {
      const locale = context.locale === 'zh' ? 'en' : 'zh'
      if (!context.languages.includes(locale)) return <span className="language-switch">{context.locale === 'en' ? 'EN' : '中文'}</span>
      return <a className="language-switch" href={listUrl(context).replace(`/${context.locale}`, `/${locale}`)} hrefLang={locale} lang={locale} aria-label={locale === 'en' ? 'Read in English' : '阅读中文版'}>{locale === 'en' ? 'EN' : '中文'}<span aria-hidden="true">↗</span></a>
    }
    case 'breadcrumbs': return <Breadcrumbs context={context} />
    case 'home-products': return <ProductCards entries={site.products.slice(0, 3)} context={context} />
    case 'home-news': return settings.showNews ? <NewsCards entries={site.articles.slice(0, 3)} context={context} /> : null
    case 'home-solutions': return settings.showSolutions ? <SolutionCards entries={site.solutions.slice(0, 2)} context={context} /> : null
    case 'filters': return <Filters context={context} />
    case 'listing': return <><p className="result-count">{context.total} {copy.results}{context.query ? ` / “${context.query}”` : ''}</p>{!context.entries.length ? <div className="empty-state"><span aria-hidden="true">↗</span><h2>{copy.noResults}</h2><p>{copy.noResultsHint}</p><a className="button" href={context.pathname}>{copy.clearFilters}</a></div> : context.model === 'products' ? <ProductCards entries={context.entries} context={context} /> : context.model === 'articles' ? <NewsCards entries={context.entries} context={context} /> : <SolutionCards entries={context.entries} context={context} />}</>
    case 'pagination': return <Pagination context={context} />
    case 'specifications': return entry && <table className="specification-table"><caption>{copy.specifications}</caption><tbody>{entry.specifications.map(specification => <tr key={specification.label}><th scope="row">{specification.label}</th><td>{specification.value}</td></tr>)}</tbody></table>
    case 'variants': return entry && entry.variants.length > 0 ? <section className="template-variants" aria-labelledby="template-variant-title"><h2 id="template-variant-title">{context.locale === 'zh' ? '产品型号' : 'Available models'}</h2><div className="template-variant-grid">{entry.variants.map(variant => <article className="template-variant" key={variant.id}>{variant.image && <img src={variant.image} alt={variant.label || variant.modelNumber} width="560" height="420" loading="lazy" />}<div><h3>{variant.modelNumber}</h3>{variant.label && <p>{variant.label}</p>}{variant.specifications.length > 0 && <dl>{variant.specifications.map((specification, index) => <div key={index}><dt>{specification.label}</dt><dd>{specification.value}</dd></div>)}</dl>}</div></article>)}</div></section> : null
    case 'content-sections': return entry && (entry.html ? <div className="prose prose--cms" dangerouslySetInnerHTML={{ __html: entry.html }} /> : <div className="prose">{entry.sections.map(section => <section id={section.id} key={section.id}><h2><a href={`#${section.id}`}>{section.title}</a></h2>{section.paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)}</section>)}</div>)
    case 'article-meta': return entry && <div className="article-meta"><span>{entry.author}</span><span>{copy.published} <time dateTime={entry.date}>{dateLabel(entry.date, context.locale)}</time></span><span>{copy.updated} <time dateTime={entry.updated}>{dateLabel(entry.updated, context.locale)}</time></span></div>
    case 'related-products': {
      const entries = entry?.relatedProducts.length ? entry.relatedProducts.map(slug => site.products.find(product => product.slug === slug)!).filter(Boolean) : site.products.filter(product => product.slug !== entry?.slug).slice(0, 3)
      return <ProductCards entries={entries} context={context} />
    }
    case 'related-news': return <NewsCards entries={site.articles.filter(article => article.slug !== entry?.slug).slice(0, 3)} context={context} />
    case 'related-solutions': return <SolutionCards entries={site.solutions.filter(solution => solution.slug !== entry?.slug).slice(0, 2)} context={context} />
    case 'adjacent-links': {
      const index = context.allEntries.findIndex(candidate => candidate.slug === entry?.slug)
      const previous = context.allEntries[index - 1]
      const next = context.allEntries[index + 1]
      return <nav className="adjacent-links" aria-label={copy.relatedNews}>{previous ? <a href={contextEntryUrl(context, context.model!, previous.slug)}><small>← {copy.previousArticle}</small><span>{previous.title}</span></a> : <span />}{next && <a href={contextEntryUrl(context, context.model!, next.slug)}><small>{copy.nextArticle} →</small><span>{next.title}</span></a>}</nav>
    }
    case 'inquiry-form': return inquiryForm || null
    case 'faq': return entry && entry.faq.length > 0 ? <section className="faq"><h2>{copy.faqTitle}</h2>{entry.faq.map(item => <details key={item.question}><summary>{item.question}</summary><p>{item.answer}</p></details>)}</section> : null
  }
}

export function TemplateView({ nodes, context, settings, inquiryForm }: { nodes: TemplateNode[]; context: PageContext; settings: TemplatePackage['settings']; inquiryForm?: ReactNode }) {
  function render(node: TemplateNode, key: number): ReactNode {
    if (typeof node === 'string') return node
    if (node.attrs['data-cms-visible'] === 'settings.showNews' && !settings.showNews) return null
    if (node.attrs['data-cms-visible'] === 'settings.showSolutions' && !settings.showSolutions) return null
    if (node.attrs['data-cms-visible'] === 'settings.showPreviewNotice' && !settings.showPreviewNotice) return null
    const attributes: Record<string, unknown> = { key }
    for (const [name, value] of Object.entries(node.attrs)) {
      if (name.startsWith('data-cms-')) continue
      attributes[({ class: 'className', tabindex: 'tabIndex', datetime: 'dateTime' } as Record<string, string>)[name] ?? name] = value
    }
    for (const name of ['href', 'src', 'alt']) {
      const field = node.attrs[`data-cms-${name}`]
      if (field) attributes[name] = binding(context, field)
    }
    const component = node.attrs['data-cms-component'] as ComponentName | undefined
    const text = node.attrs['data-cms-text']
    const children = component ? [renderComponent(component, context, settings, inquiryForm)] : text ? [binding(context, text)] : node.children.map(render)
    return createElement(node.tag, attributes, ...children)
  }
  return <div className="template-root" data-template-id="enterprise-standard" data-template-page={context.pageId} style={{ '--brand': settings.brandColor, '--accent': settings.accentColor } as CSSProperties}>{nodes.map((node, index) => <Fragment key={index}>{render(node, index)}</Fragment>)}</div>
}
