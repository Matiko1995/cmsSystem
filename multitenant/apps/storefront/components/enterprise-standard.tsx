import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import rawBundle from '../../../templates/.generated/enterprise-standard.json'
import type { Entry as CmsEntry, Locale, SiteData, Tenant } from '@cms/types'
import { cleanHtml } from '@cms/sanitize'
import { pageMetadata, serializeJsonLd, structuredData } from '../../../packages/template-kit/seo'
import type { PageContext } from '../../../packages/template-kit/model'
import type { Entry, TemplatePackage, TemplateSite } from '../../../packages/template-kit/contracts'
import { TemplateView } from '../../../packages/template-kit/view'
import { InquiryForm } from './inquiry-form'
import { enterpriseHomeCopy } from '../../../packages/core/enterprise-home'

const bundle = rawBundle as TemplatePackage
const fallbackImages = {
  product: '/template-assets/images/sheet-neutral.svg',
  article: '/template-assets/images/article-material.svg',
  page: '/template-assets/images/material-study.svg',
} as const

type SearchParams = Record<string, string | string[] | undefined>

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value
}

function dateOnly(value: string) {
  const match = value.match(/^\d{4}-\d{2}-\d{2}/)
  return match?.[0] || '2026-01-01'
}

function categoryFor(site: SiteData, entry: CmsEntry, locale: Locale) {
  const category = site.categories.find(candidate => candidate.id === entry.categoryId)
  return { slug: category?.slug || 'general', label: category?.name[locale] || (locale === 'zh' ? '综合内容' : 'General') }
}

function imageFor(entry: CmsEntry, model: 'products' | 'articles' | 'pages') {
  const source = entry.cover ? `/api/media/${entry.cover}` : fallbackImages[model === 'products' ? 'product' : model === 'articles' ? 'article' : 'page']
  if (!entry.cover || process.env.NETLIFY !== 'true') return source
  return `/.netlify/images?url=${encodeURIComponent(source)}&w=1200&fit=cover`
}

function sectionFor(entry: CmsEntry, locale: Locale) {
  const text = entry.summary[locale].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
  return [{ id: 'overview', title: locale === 'zh' ? '内容概览' : 'Overview', paragraphs: [text || entry.title[locale]] }]
}

function toTemplateEntry(entry: CmsEntry, model: 'products' | 'articles' | 'pages', locale: Locale, site: SiteData): Entry {
  const category = categoryFor(site, entry, locale)
  return {
    slug: entry.slug,
    title: entry.title[locale] || entry.title.en || entry.title.zh,
    summary: entry.summary[locale] || entry.summary.en || entry.summary.zh,
    category: category.slug,
    categoryLabel: category.label,
    image: imageFor(entry, model),
    imageAlt: `${entry.title[locale] || entry.title.en || entry.title.zh} · ${site.settings.siteName}`,
    date: dateOnly(entry.publishedAt || entry.updatedAt || entry.createdAt),
    updated: dateOnly(entry.updatedAt || entry.createdAt),
    author: site.settings.siteName,
    code: model === 'products' ? entry.slug.replaceAll('-', ' ').toUpperCase() : model === 'articles' ? 'RESOURCE' : 'PAGE',
    sections: sectionFor(entry, locale),
    html: cleanHtml(entry.body[locale] || entry.body.en || entry.body.zh),
    specifications: entry.specifications.map(specification => ({ label: specification.label[locale] || specification.label.en || specification.label.zh, value: specification.value[locale] || specification.value.en || specification.value.zh })),
    variants: (entry.variants || []).map((variant, index) => ({ id: variant.id || `${entry.id}-variant-${index}`, modelNumber: variant.modelNumber, label: variant.label[locale] || variant.label.en || variant.label.zh, image: variant.image ? `/api/media/${variant.image}` : null, specifications: variant.specifications.map(specification => ({ label: specification.label[locale] || specification.label.en || specification.label.zh, value: specification.value[locale] || specification.value.en || specification.value.zh })) })),
    relatedProducts: [],
    faq: [],
  }
}

function copyFor(site: SiteData, locale: Locale, preview: boolean) {
  const base = { ...bundle.mock[locale].copy }
  const about = site.pages.find(entry => entry.slug === 'about')
  const language = locale === 'zh'
  return {
    ...base,
    skip: language ? '跳过导航' : 'Skip navigation',
    preview: preview ? (language ? '预览环境' : 'Preview environment') : '',
    demoNotice: preview ? (language ? '当前页面为众晨模板预览。' : 'This is a Zhongchen template preview.') : '',
    homeKicker: language ? '众晨 / 工程塑料' : 'ZCUHMWPE / ENGINEERING PLASTICS',
    homeTitle: language ? '为真实工况' : 'Wear parts built for',
    homeAccent: language ? '而设计。' : 'real work.',
    homeDescription: site.settings.tagline[locale],
    previewImageAlt: language ? '众晨企业网站分享图' : 'Zhongchen enterprise website preview image',
    heroNote: language ? '提供工况、尺寸、数量与图纸，我们将逐项确认材料与加工方案。' : 'Share the operating conditions, dimensions, quantity and drawings. We will review the material and machining route with you.',
    materialStudy: language ? '材料与工况研究' : 'MATERIAL / APPLICATION STUDY',
    heroImageAlt: language ? '工程塑料材料与耐磨应用示意图' : 'Engineering plastic material and wear application study',
    heroCaption: language ? '板材、耐磨衬板与定制件' : 'Sheets, wear liners and custom parts',
    materialRail: language ? '材料范围' : 'MATERIAL RANGE',
    customParts: language ? '按图定制' : 'CUSTOM PARTS',
    homeProductsTitle: language ? '产品系列' : 'Product families',
    productsKicker: language ? '产品 / 材料 / 加工' : 'PRODUCTS / MATERIAL / MACHINING',
    productsTitle: language ? '面向耐磨、滑动与抗冲击工况的产品' : 'Materials for wear, sliding and impact applications',
    productsDescription: language ? '从标准板材到按图加工件，先从工况和尺寸开始确认。' : 'From standard sheets to drawing-based machined parts, start with the operating conditions and dimensions.',
    homeNewsTitle: language ? '技术文章与资料' : 'Technical resources',
    newsKicker: language ? '知识 / 动态 / 资料' : 'KNOWLEDGE / RESOURCES',
    newsTitle: language ? '把材料选择说清楚' : 'Make the material decision clearer',
    newsDescription: language ? '围绕材料、尺寸、固定方式和加工要求，持续整理可复用的技术信息。' : 'Practical notes on material, dimensions, fixing methods and machining requirements.',
    about: about?.title[locale] || (language ? '关于众晨' : 'About Zhongchen'),
    contact: language ? '联系我们' : 'Contact',
    products: language ? '产品' : 'Products',
    news: language ? '技术资料' : 'Resources',
    solutions: language ? '应用方案' : 'Applications',
    viewApplications: language ? '查看应用方向' : 'View applications',
    viewSolution: language ? '查看方案' : 'View application',
    allSolutions: language ? '全部应用方案' : 'All applications',
    footerDescription: site.settings.tagline[locale],
    footerNote: site.settings.address[locale],
    copyright: site.settings.copyright[locale],
    demoFooter: site.settings.icp ? `ICP备案：${site.settings.icp}` : '',
    notFoundTitle: language ? '页面不存在' : 'Page not found',
    notFoundDescription: language ? '当前地址没有对应的公开内容，请返回首页或浏览产品目录。' : 'This address does not match a published page. Return home or browse the product directory.',
    backHome: language ? '返回首页' : 'Return home',
    formNotice: language ? '请留下真实的工况与尺寸信息，便于我们回复。' : 'Share the real operating conditions and dimensions so our team can reply usefully.',
    articleDisclaimer: language ? '内容仅作技术交流，具体规格以确认的报价和文件为准。' : 'For technical discussion only. Confirm specifications in the quotation and documentation.',
    imageDisclaimer: language ? '示意图仅用于说明材料与应用方向。' : 'Illustration for material and application discussion only.',
    specDisclaimer: language ? '最终牌号、公差、文件和交期以实际报价确认为准。' : 'Final grade, tolerances, documents and lead time are confirmed in the quotation.',
    projectTitle: language ? '从下一件耐磨部件开始。' : 'Start with the next wear part.',
    projectDescription: language ? '告诉我们应用、尺寸与数量，我们会协助确认合适的产品路径。' : 'Tell us the application, dimensions and quantity. We will help confirm the right product route.',
    projectKicker: language ? '询盘 / 技术沟通' : 'INQUIRY / TECHNICAL DISCUSSION',
    startProject: language ? '提交需求' : 'Share your requirements',
    ...enterpriseHomeCopy(site.home[locale]),
  }
}

function contextFor(site: SiteData, tenant: Tenant, locale: Locale, path: string[], search: SearchParams, preview: boolean): PageContext | null {
  const products = site.products.map(entry => toTemplateEntry(entry, 'products', locale, site))
  const articles = site.articles.map(entry => toTemplateEntry(entry, 'articles', locale, site))
  const pages = site.pages.map(entry => toTemplateEntry(entry, 'pages', locale, site))
  const copy = copyFor(site, locale, preview)
  const aboutSlug = site.pages.find(entry => entry.slug === 'about')?.slug || site.pages[0]?.slug || 'about'
  const brand = { name: site.settings.siteName, descriptor: site.settings.tagline[locale], email: site.settings.email || (locale === 'zh' ? '邮箱请联系' : 'Email on request'), location: site.settings.address[locale] }
  const templateSite: TemplateSite = { locale, brand, copy, products, articles, solutions: [], pages }
  const pathname = `/${locale}${path.length ? `/${path.join('/')}` : ''}`
  let model: 'products' | 'articles' | 'pages' | undefined
  let pageId: PageContext['pageId'] = 'home'
  let entry: Entry | undefined
  let routeCategory = ''
  if (!path.length) {
    pageId = 'home'
  } else if (path[0] === 'products' && path.length === 1) {
    model = 'products'
    pageId = 'productList'
  } else if (path[0] === 'products' && path.length === 2) {
    model = 'products'
    pageId = 'productDetail'
    entry = products.find(candidate => candidate.slug === path[1])
  } else if (path[0] === 'articles' && path.length === 1) {
    model = 'articles'
    pageId = 'newsList'
  } else if (path[0] === 'articles' && path.length === 2) {
    model = 'articles'
    pageId = 'newsDetail'
    entry = articles.find(candidate => candidate.slug === path[1])
  } else if (path[0] === 'category' && path.length === 2 && site.categories.some(category => category.slug === path[1])) {
    model = 'products'
    pageId = 'productList'
    routeCategory = path[1]
  } else if (path.length === 1 && path[0] === 'contact') {
    pageId = 'contact'
  } else if (path.length === 1) {
    model = 'pages'
    pageId = 'pageDetail'
    entry = pages.find(candidate => candidate.slug === path[0])
  }
  if (pageId === 'home' && path.length) return null
  if (pageId !== 'home' && pageId !== 'contact' && !entry && pageId !== 'productList' && pageId !== 'newsList' && pageId !== 'pageDetail') return null
  if (pageId === 'pageDetail' && !entry) return null
  const allEntries = model === 'products' ? products : model === 'articles' ? articles : model === 'pages' ? pages : []
  const query = (first(search.q) || '').trim().slice(0, 100)
  const category = routeCategory || (first(search.category) || '').trim().slice(0, 80)
  const pageValue = first(search.page) || '1'
  if (!/^[1-9]\d{0,5}$/.test(pageValue)) return null
  const pageNumber = Number(pageValue)
  const isList = pageId === 'productList' || pageId === 'newsList'
  if (!isList && (pageNumber !== 1 || query || category)) return null
  if (category && !site.categories.some(candidate => candidate.slug === category) && !allEntries.some(candidate => candidate.category === category)) return null
  const filtered = allEntries.filter(candidate => (!category || candidate.category === category) && (!query || `${candidate.title} ${candidate.summary} ${candidate.code}`.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale))))
  const pageSize = bundle.settings.pageSize
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  if (pageNumber > totalPages) return null
  const pageEntry = entry
  const page = pageId === 'home'
    ? { title: `${copy.homeTitle} ${copy.homeAccent}`, description: copy.homeDescription, kicker: copy.homeKicker }
    : pageId === 'productList'
      ? { title: copy.productsTitle, description: copy.productsDescription, kicker: copy.productsKicker }
      : pageId === 'newsList'
        ? { title: copy.newsTitle, description: copy.newsDescription, kicker: copy.newsKicker }
        : pageId === 'contact'
          ? { title: copy.contact, description: copy.projectDescription, kicker: copy.projectKicker }
          : { title: pageEntry?.title || '', description: pageEntry?.summary || '', kicker: pageEntry?.categoryLabel || '' }
  const settings = site.settings.seo[locale]
  const seoSource = pageEntry && model ? site[model].find(candidate => candidate.slug === pageEntry.slug) : undefined
  const seo = pageEntry ? { title: seoSource?.seo[locale].title || pageEntry.title, description: seoSource?.seo[locale].description || pageEntry.summary, keywords: seoSource?.seo[locale].keywords || '' } : pageId === 'home' ? { title: site.settings.seo[locale].title || page.title, description: settings.description || page.description, keywords: settings.keywords } : { title: page.title, description: page.description, keywords: '' }
  const available = (site.settings.availableLocales || ['en', 'zh']).filter((candidate): candidate is Locale => candidate === 'en' || candidate === 'zh')
  const languages = available.filter(alternate => {
    if (!pageEntry) return true
    return Boolean(seoSource?.title[alternate])
  })
  const links = { home: `/${locale}`, products: `/${locale}/products`, news: `/${locale}/articles`, solutions: `/${locale}/solution`, contact: `/${locale}/contact`, about: `/${locale}/${aboutSlug}` }
  return { locale, languages, pageId, pathname, copy, brand, site: templateSite, preview, page, seo, entry, allEntries, entries: filtered.slice((pageNumber - 1) * pageSize, pageNumber * pageSize), total: filtered.length, pageNumber, totalPages, query, category, model, links, paths: { products: 'products', articles: 'articles', solutions: 'solution', pages: '' }, origin: tenant.origin }
}

export function enterpriseMetadata(site: SiteData, tenant: Tenant, locale: Locale, path: string[], search: SearchParams, preview: boolean): Metadata {
  const context = contextFor(site, tenant, locale, path, search, preview)
  if (!context) return {}
  return pageMetadata(bundle, context)
}

export function EnterpriseStandardSite({ site, tenant, locale, path, search, preview }: { site: SiteData; tenant: Tenant; locale: Locale; path: string[]; search: SearchParams; preview: boolean }) {
  const context = contextFor(site, tenant, locale, path, search, preview)
  if (!context) notFound()
  const settings = { ...bundle.settings, showNews: site.articles.length > 0, showSolutions: false, showPreviewNotice: preview }
  const inquiryForm = <InquiryForm locale={locale} preview={preview} products={context.site.products.map(product => ({ slug: product.slug, title: product.title }))} />
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData({ ...bundle, settings }, context)) }} /><TemplateView nodes={bundle.trees[context.pageId]} context={context} settings={settings} inquiryForm={inquiryForm} /></>
}

export { contextFor as enterpriseContextFor }
