import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { enterpriseTemplateEnabled, resolveTenant, previewMode, zhongchenTemplateEnabled } from '@cms/tenant'
import { getSite } from '@cms/repository'
import { isLocale, type ContentKind, type Entry, type Locale } from '@cms/types'
import { cleanHtml } from '@cms/sanitize'
import { SiteShell, ThemeTree, ProductCard } from '@/components/theme'
import { InquiryForm } from '@/components/inquiry-form'
import { CanghanSite, CanghanStructuredData } from '@/components/canghan'
import { canghanMetadata } from '@/components/canghan-metadata'
import { EnterpriseStandardSite, enterpriseMetadata } from '@/components/enterprise-standard'
import { splitHomeBlocks } from '@cms/home-layout'
import { compositionPageFor } from '../../../../../packages/template-kit/composition'

export const dynamic = 'force-dynamic'
type Props = { params: Promise<{ locale: string; path?: string[] }>; searchParams?: Promise<Record<string, string | string[] | undefined>> }
async function pageContext(props: Props) {
  const params = await props.params
  const tenant = await resolveTenant()
  const site = await getSite(tenant)
  if (tenant.theme === 'canghan') {
    const path = [params.locale, ...params.path || []]
    if (path.length === 1 && ['index.html','products.html','about.html','contact.html'].includes(path[0])) {
      const query = new URLSearchParams()
      for (const [key,value] of Object.entries(await props.searchParams || {})) for (const item of Array.isArray(value) ? value : value === undefined ? [] : [value]) query.append(key,item)
      permanentRedirect(`${path[0]==='index.html' ? '/' : `/${path[0].replace(/\.html$/,'')}`}${query.size ? `?${query}` : ''}`)
    }
    const valid = path.length===1 && (['products','articles','contact'].includes(path[0]) || site.pages.some(page=>page.slug===path[0])) || path.length===2 && (path[0]==='products' && site.products.some(product=>product.slug===path[1]) || path[0]==='articles' && site.articles.some(article=>article.slug===path[1]) || path[0]==='category' && site.categories.some(category=>category.slug===path[1]))
    if (!valid) notFound()
    return { locale:'en' as Locale,path,tenant,site }
  }
  if (!isLocale(params.locale)) notFound()
  return { locale: params.locale, path: params.path || [], tenant, site }
}
function findEntry(path: string[], site: Awaited<ReturnType<typeof getSite>>) {
  if (path.length === 1) return site.pages.find(entry => entry.slug === path[0])
  if (path.length === 2 && ['products', 'articles'].includes(path[0])) return site[path[0] as 'products' | 'articles'].find(entry => entry.slug === path[1])
  return undefined
}
const zhongchenSectionIds = new Set(['applications', 'capability', 'material', 'process', 'quote', 'resources'])
const zhongchenSectionTitles: Record<string, { en: string; zh: string }> = {
  applications: { en: 'Applications', zh: '应用行业' },
  capability: { en: 'Capability & Quality', zh: '能力与质量' },
  material: { en: 'Material Data', zh: '材料数据' },
  process: { en: 'Process', zh: '制造流程' },
  quote: { en: 'Drawings & Documents', zh: '图纸与文件' },
  resources: { en: 'Technical resources', zh: '技术文章' },
}
function findHomeBlock(site: Awaited<ReturnType<typeof getSite>>, locale: Locale, id: string) {
  return site.home[locale].blocks.find(block => block.id === id)
}
function plainText(value: string) {
  return value.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
}
function serializeJsonLd(value: unknown) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}
function ProductVariants({ entry, locale }: { entry: Entry; locale: Locale }) {
  if (!entry.variants?.length) return null
  return <section className="zc-variants" aria-labelledby="product-models"><h2 id="product-models">{locale === 'zh' ? '产品型号' : 'Available models'}</h2><div className="zc-variant-grid">{entry.variants.map((variant, index) => <article className="zc-variant" key={variant.id || `${variant.modelNumber}-${index}`}>{variant.image && <img src={`/api/media/${variant.image}`} alt={variant.label[locale] || variant.modelNumber} loading="lazy" width="560" height="420" />}<div><h3>{variant.modelNumber}</h3>{variant.label[locale] && <p>{variant.label[locale]}</p>}{variant.specifications.length > 0 && <dl>{variant.specifications.map((specification, specIndex) => <div key={specIndex}><dt>{specification.label[locale]}</dt><dd>{specification.value[locale]}</dd></div>)}</dl>}</div></article>)}</div></section>
}
function ZhongchenStructuredData({ site, tenant, locale, path, entry }: { site: Awaited<ReturnType<typeof getSite>>; tenant: Awaited<ReturnType<typeof resolveTenant>>; locale: Locale; path: string[]; entry?: Entry }) {
  const url = `${tenant.origin}/${locale}${path.length ? `/${path.join('/')}` : ''}`
  const description = plainText(entry?.summary[locale] || site.settings.seo[locale].description)
  const base = { '@context': 'https://schema.org', url, inLanguage: locale === 'zh' ? 'zh-CN' : 'en-US', description }
  const data = !path.length
    ? { '@context': 'https://schema.org', '@graph': [{ ...base, '@type': 'WebSite', name: site.settings.siteName }, { '@type': 'Organization', name: site.settings.siteName, url: tenant.origin, email: site.settings.email || undefined, telephone: site.settings.phone || undefined, logo: site.settings.logo ? `${tenant.origin}/api/media/${site.settings.logo}` : undefined }] }
    : entry?.status === 'published' && path[0] === 'products'
      ? { ...base, '@type': 'Product', name: entry.title[locale], brand: { '@type': 'Brand', name: site.settings.siteName }, image: entry.cover ? `${tenant.origin}/api/media/${entry.cover}` : undefined }
      : entry?.status === 'published' && path[0] === 'articles'
        ? { ...base, '@type': 'Article', headline: entry.title[locale], datePublished: entry.publishedAt || undefined, dateModified: entry.updatedAt, author: { '@type': 'Organization', name: site.settings.siteName } }
        : { ...base, '@type': path[0] === 'products' || path[0] === 'articles' ? 'CollectionPage' : 'WebPage', name: entry?.title[locale] || zhongchenSectionTitles[path[0]]?.[locale] || site.settings.siteName }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />
}
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { locale, path, tenant, site } = await pageContext(props)
  if (tenant.theme === 'canghan') return canghanMetadata(site,tenant,path,previewMode())
  if (enterpriseTemplateEnabled(tenant)) return enterpriseMetadata(site, tenant, locale, path, await props.searchParams || {}, previewMode())
  const entry = findEntry(path, site)
  const fallback = site.settings.seo[locale]
  const category = path[0] === 'category' && path.length === 2 ? site.categories.find(item => item.slug === path[1]) : undefined
  const sectionTitle = category?.name[locale] || (path[0] === 'products' ? (locale === 'en' ? 'Products' : '产品中心') : path[0] === 'articles' ? (locale === 'en' ? 'Technical resources' : '技术文章') : path[0] === 'contact' ? (locale === 'en' ? 'Contact' : '联系我们') : zhongchenSectionTitles[path[0]]?.[locale] || '')
  const title = entry?.seo[locale].title || entry?.title[locale] || (sectionTitle ? `${sectionTitle} · ${site.settings.siteName}` : fallback.title)
  const suffix = path.length ? `/${path.join('/')}` : ''
  const translated = (site.settings.availableLocales || ['en', 'zh']).filter(language => !entry || entry.title[language].trim())
  const languages = Object.fromEntries(translated.map(language => [language === 'zh' ? 'zh-Hans' : 'en', `/${language}${suffix}`]))
  if (translated.length) languages['x-default'] = `/${translated[0]}${suffix}`
  return { title, description: entry?.seo[locale].description || entry?.summary[locale] || fallback.description, keywords: entry?.seo[locale].keywords || fallback.keywords, metadataBase: new URL(tenant.origin), alternates: { canonical: `/${locale}${suffix}`, languages }, robots: previewMode() ? { index: false, follow: false } : undefined, openGraph: { title, url: `${tenant.origin}/${locale}${suffix}`, siteName: site.settings.siteName }, twitter: { card: 'summary_large_image', title, description: entry?.seo[locale].description || entry?.summary[locale] || fallback.description } }
}
export default async function Page(props: Props) {
  const { locale, path, site, tenant } = await pageContext(props)
  if (tenant.theme === 'canghan') { const interest = (await props.searchParams)?.product; return <><CanghanStructuredData site={site} tenant={tenant} path={path} /><CanghanSite site={site} path={path} preview={previewMode()} interest={typeof interest==='string'?interest:''} /></> }
  if (enterpriseTemplateEnabled(tenant)) return <EnterpriseStandardSite site={site} tenant={tenant} locale={locale} path={path} search={await props.searchParams || {}} preview={previewMode()} />
  let content
  let banner = null
  if (!path.length) {
    const parts = splitHomeBlocks(site.home[locale].blocks)
    banner = <>{parts.banner.map(block => <ThemeTree key={block.id} node={block.tree} site={site} locale={locale} />)}</>
    content = parts.context.map(block => <ThemeTree key={block.id} node={block.tree} site={site} locale={locale} />)
  }
  else if (zhongchenTemplateEnabled(tenant) && path.length === 1 && zhongchenSectionIds.has(path[0])) {
    const block = findHomeBlock(site, locale, path[0])
    if (!block) notFound()
    content = <ThemeTree node={block.tree} site={site} locale={locale} />
  }
  else if (path.length === 1 && path[0] === 'contact') content = <section className="zc-sec"><div className="zc-home__wrap zc-contact-grid"><div><p className="zc-sec__label">DRAWING TO DELIVERY</p><h1 className="zc-sec__title">{locale === 'en' ? 'Let’s work on your next wear part.' : '从您的下一件耐磨部件开始。'}</h1><p>{locale === 'en' ? 'Share your application and requirements. Specifications and lead times are confirmed individually.' : '告诉我们您的应用与需求，具体规格和交期将逐项确认。'}</p>{site.settings.email && <p><a href={`mailto:${site.settings.email}`}>{site.settings.email}</a></p>}{site.settings.phone && <p><a href={`tel:${site.settings.phone}`}>{site.settings.phone}</a></p>}<p>{site.settings.address[locale]}</p><p className="zc-form-note">{locale === 'en' ? 'For confidential drawings, first request a secure transfer channel from our team.' : '机密图纸请先与团队确认安全传输方式，勿提交至公开表单。'}</p></div><InquiryForm locale={locale} preview={previewMode()} /></div></section>
  else if (path.length === 1 && ['products', 'articles'].includes(path[0])) {
    const kind = path[0] as 'products' | 'articles'
    content = <section className="zc-sec"><div className="zc-home__wrap"><p className="zc-sec__label">ZCUHMWPE / {kind.toUpperCase()}</p><h1 className="zc-sec__title">{kind === 'products' ? (locale === 'en' ? 'Engineered for the way you work.' : '为实际工况而设计。') : (locale === 'en' ? 'Material knowledge. Practical answers.' : '材料知识，实用解答。')}</h1><Listing entries={site[kind]} kind={kind} locale={locale} /></div></section>
  } else if (path.length === 2 && path[0] === 'category') {
    const category = site.categories.find(item => item.slug === path[1])
    if (!category) notFound()
    const descendants = new Set([category.id])
    for (let count = 0; count < site.categories.length; count++) for (const candidate of site.categories) if (candidate.parentId && descendants.has(candidate.parentId)) descendants.add(candidate.id)
    content = <section className="zc-sec"><div className="zc-home__wrap"><h1>{category.name[locale]}</h1><Listing entries={site.products.filter(entry => entry.categoryId && descendants.has(entry.categoryId))} kind="products" locale={locale} /><Listing entries={site.articles.filter(entry => entry.categoryId && descendants.has(entry.categoryId))} kind="articles" locale={locale} /></div></section>
  } else {
    const entry = findEntry(path, site)
    if (!entry) notFound()
    const kind: ContentKind = path.length === 1 ? 'pages' : path[0] as 'products' | 'articles'
    const siblings = site[kind]
    const index = siblings.findIndex(candidate => candidate.id === entry.id)
    const related = siblings.filter(candidate => candidate.id !== entry.id && candidate.categoryId === entry.categoryId).slice(0, 3)
    const href = (candidate: Entry) => kind === 'pages' ? `/${locale}/${candidate.slug}` : `/${locale}/${kind}/${candidate.slug}`
    content = <><article className="zc-sec"><div className="zc-home__wrap"><nav className="zc-breadcrumb"><Link href={`/${locale}`}>{locale === 'en' ? 'Home' : '首页'}</Link> / {kind !== 'pages' && <><Link href={`/${locale}/${kind}`}>{kind === 'products' ? (locale === 'en' ? 'Products' : '产品') : (locale === 'en' ? 'Resources' : '文章')}</Link> / </>}{entry.title[locale]}</nav><div className={kind === 'products' ? 'zc-detail-grid' : 'zc-reading'}><div><p className="zc-sec__label">{kind === 'products' ? 'UHMWPE PRODUCT FAMILY' : site.settings.siteName}</p><h1 className="zc-detail-title">{entry.title[locale]}</h1>{entry.publishedAt && <time dateTime={entry.publishedAt}>{new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(entry.publishedAt))}</time>}<p className="zc-detail-lede">{entry.summary[locale]}</p><div className="zc-prose" dangerouslySetInnerHTML={{ __html: cleanHtml(entry.body[locale]) }} />{entry.specifications.length > 0 && <dl className="zc-spec-table">{entry.specifications.map((specification, specIndex) => <div key={specIndex}><dt>{specification.label[locale]}</dt><dd>{specification.value[locale]}</dd></div>)}</dl>}{kind === 'products' && <Link className="zc-btn zc-btn--solid" href={`/${locale}/contact`}>{locale === 'en' ? 'Discuss your specification →' : '咨询产品规格 →'}</Link>}</div>{kind === 'products' && <aside><ProductCard product={entry} locale={locale} index={index} /><p className="zc-form-note">{locale === 'en' ? 'Specifications reproduced from the supplied homepage. Confirm availability and grade in your quotation.' : '规格信息来自提供的首页素材，供货范围及牌号请以实际报价确认为准。'}</p></aside>}</div>{kind === 'products' && <ProductVariants entry={entry} locale={locale} />}<nav className="zc-adjacent">{siblings[index - 1] && <Link href={href(siblings[index - 1])}>← {siblings[index - 1].title[locale]}</Link>}{siblings[index + 1] && <Link href={href(siblings[index + 1])}>{siblings[index + 1].title[locale]} →</Link>}</nav></div></article>{kind !== 'pages' && related.length > 0 && <section className="zc-sec zc-sec--soft"><div className="zc-home__wrap"><h2>{locale === 'en' ? 'Related resources' : '相关推荐'}</h2><Listing entries={related} kind={kind} locale={locale} /></div></section>}</>
  }
  return <SiteShell site={site} locale={locale} preview={previewMode()} page={compositionPageFor(path)} banner={banner}><ZhongchenStructuredData site={site} tenant={tenant} locale={locale} path={path} entry={findEntry(path, site)} />{content}</SiteShell>
}
function Listing({ entries, kind, locale }: { entries: Entry[]; kind: ContentKind; locale: Locale }) {
  if (!entries.length) return <p>{locale === 'en' ? 'No published items yet.' : '暂无已发布内容。'}</p>
  return kind === 'products' ? <div className="zc-products zc-listing">{entries.map((entry, index) => <ProductCard key={entry.id} product={entry} index={index} locale={locale} />)}</div> : <div className="zc-article-list">{entries.map(entry => <Link key={entry.id} href={`/${locale}/articles/${entry.slug}`}><span>RESOURCE ↗</span><h2>{entry.title[locale]}</h2><p>{entry.summary[locale]}</p></Link>)}</div>
}
