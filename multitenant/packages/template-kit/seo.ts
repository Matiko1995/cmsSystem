import type { Metadata } from 'next'
import type { PageContext } from './model'
import { contextEntryUrl, listUrl } from './model'
import type { TemplatePackage } from './contracts'

export const previewOrigin = 'http://127.0.0.1:3430'

export function pageMetadata(bundle: TemplatePackage, context: PageContext): Metadata {
  const origin = context.origin || previewOrigin
  const seo = context.seo
  const baseTitle = `${seo?.title || context.page.title}${context.pageNumber > 1 ? ` · ${context.copy.page} ${context.pageNumber}` : ''}`
  const title = baseTitle.includes(context.brand.name) ? baseTitle : `${baseTitle}${bundle.seo.titleSeparator}${context.brand.name}`
  const description = seo?.description || context.page.description
  const canonical = `${origin}${listUrl(context)}`
  const languages = Object.fromEntries(context.languages.map(locale => [locale, `${origin}${listUrl(context).replace(`/${context.locale}`, `/${locale}`)}`]))
  if (context.languages.length) languages['x-default'] = `${origin}${listUrl(context).replace(`/${context.locale}`, `/${context.languages[0]}`)}`
  return {
    title, description, keywords: seo?.keywords || undefined, metadataBase: new URL(origin),
    robots: context.preview ? { index: false, follow: false } : undefined, alternates: { canonical, languages },
    openGraph: { title, description, url: canonical, siteName: context.brand.name, locale: context.locale === 'zh' ? 'zh_CN' : 'en_US', type: 'website', images: [{ url: context.entry?.image || '/template-assets/images/share-card.png', width: 1200, height: 630, alt: context.copy.previewImageAlt }] },
    twitter: { card: 'summary_large_image', title, description, images: [context.entry?.image || '/template-assets/images/share-card.png'] },
  }
}

export function structuredData(bundle: TemplatePackage, context: PageContext) {
  const origin = context.origin || previewOrigin
  const canonical = `${origin}${listUrl(context)}`
  const organizationId = `${origin}/#organization`
  const graph: Record<string, unknown>[] = [
    { '@type': 'Organization', '@id': organizationId, name: context.brand.name, description: context.copy.demoNotice || context.page.description, url: `${origin}${context.links.home}` },
    { '@type': 'WebSite', '@id': `${origin}/${context.locale}#website`, name: context.brand.name, url: `${origin}${context.links.home}`, inLanguage: context.locale, publisher: { '@id': organizationId } },
    { '@type': bundle.seo.pages[context.pageId], '@id': `${canonical}#page`, url: canonical, name: context.page.title, description: context.page.description, inLanguage: context.locale, isPartOf: { '@id': `${origin}/${context.locale}#website` } },
  ]
  const main = graph[2]
  if (context.entry) {
    main.image = context.entry.image.startsWith('http') ? context.entry.image : `${origin}${context.entry.image}`
    if (context.pageId === 'productDetail') {
      delete main.inLanguage
      delete main.isPartOf
      main.sku = context.entry.code
      main.additionalProperty = context.entry.specifications.map(specification => ({ '@type': 'PropertyValue', name: specification.label, value: specification.value }))
    }
    if (context.pageId === 'newsDetail') {
      main.headline = context.entry.title
      main.datePublished = context.entry.date
      main.dateModified = context.entry.updated
      main.author = { '@type': 'Organization', name: context.entry.author }
      main.publisher = { '@id': organizationId }
      main.mainEntityOfPage = canonical
    }
  }
  if (context.pageId.endsWith('List')) main.mainEntity = { '@type': 'ItemList', itemListElement: context.entries.map((entry, position) => ({ '@type': 'ListItem', position: (context.pageNumber - 1) * bundle.settings.pageSize + position + 1, name: entry.title, url: `${origin}${contextEntryUrl(context, context.model!, entry.slug)}` })) }
  if (context.pageId !== 'home') {
    const crumbs = [{ name: context.copy.home, url: context.links.home }]
    if (context.entry && context.model !== 'pages') crumbs.push({ name: context.copy[context.model === 'articles' ? 'news' : context.model!], url: context.links[context.model === 'articles' ? 'news' : context.model as 'products' | 'solutions'] })
    crumbs.push({ name: context.page.title, url: listUrl(context) })
    graph.push({ '@type': 'BreadcrumbList', itemListElement: crumbs.map((crumb, index) => ({ '@type': 'ListItem', position: index + 1, name: crumb.name, item: `${origin}${crumb.url}` })) })
  }
  return { '@context': 'https://schema.org', '@graph': graph }
}

export function serializeJsonLd(value: unknown) { return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') }
