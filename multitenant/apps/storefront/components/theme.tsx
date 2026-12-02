import { createElement, type ReactNode } from 'react'
import Link from 'next/link'
import type { Category, Entry, Locale, SiteData, TreeNode } from '@cms/types'
import { HeroScene } from './hero-scene'
import rawComposition from '../../../templates/.generated/zhongchen-industrial.json'
import { CompositionView } from '../../../packages/template-kit/composition-view'
import type { CompositionPackage, CompositionPageId } from '../../../packages/template-kit/composition'

const composition = rawComposition as CompositionPackage

const allowedTags = new Set(['header', 'footer', 'nav', 'main', 'section', 'div', 'span', 'p', 'a', 'h1', 'h2', 'h3', 'h4', 'ul', 'ol', 'li', 'strong', 'em', 'br', 'small', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'caption', 'i', 'sup', 'sub', 'b'])
const safeHref = (href: string) => /^(\/(?!\/)|#|https:\/\/|mailto:|tel:)/.test(href) ? href : '#'
const sectionRoutes: Record<string, string> = {
  products: 'products',
  applications: 'applications',
  capability: 'capability',
  material: 'material',
  process: 'process',
  quote: 'quote',
  resources: 'articles',
}
function resolveThemeHref(href: string, locale: Locale) {
  const match = href.match(new RegExp(`^/${locale}#([a-z0-9-]+)$`, 'i'))
  if (!match) return href
  const route = sectionRoutes[match[1].toLowerCase()]
  return route ? `/${locale}/${route}` : href
}
export function ThemeTree({ node, site, locale }: { node: TreeNode | string; site: SiteData; locale: Locale }): ReactNode {
  if (typeof node === 'string') return node
  if (!allowedTags.has(node.tag)) return null
  const attrs: Record<string, string> = {}
  for (const [key, value] of Object.entries(node.attrs)) {
    if (key === 'class') attrs.className = value
    else if (['id', 'title', 'role', 'scope'].includes(key) || key.startsWith('aria-')) attrs[key] = value
    else if (key === 'colspan') attrs.colSpan = value
    else if (key === 'href') attrs.href = safeHref(resolveThemeHref(value, locale))
  }
  if (node.tag === 'br') return <br />
  if (attrs.id === 'zc-hero-stage') return <div {...attrs}><HeroScene /></div>
  if (attrs.className === 'zc-logo__mark') return site.settings.logo ? <img src={`/api/media/${site.settings.logo}`} alt={site.settings.siteName} style={{ maxWidth: 160, maxHeight: 44, objectFit: 'contain' }} /> : <span {...attrs}>{site.settings.siteName}</span>
  if (attrs.className === 'zc-logo__sub') return <span {...attrs}>{site.settings.tagline[locale]}</span>
  if (attrs.className === 'zc-foot__contact') return <ul {...attrs}>{site.settings.phone && <li>Tel · <a href={`tel:${site.settings.phone}`}>{site.settings.phone}</a></li>}{site.settings.whatsapp && <li>WhatsApp · <a href={`https://wa.me/${site.settings.whatsapp.replace(/\D/g, '')}`}>{site.settings.whatsapp}</a></li>}<li>Email · {site.settings.email ? <a href={`mailto:${site.settings.email}`}>{site.settings.email}</a> : (locale === 'en' ? 'To be confirmed' : '待确认')}</li>{site.settings.address[locale] && <li>{site.settings.address[locale]}</li>}</ul>
  if (attrs.className === 'zc-foot__bar') return <div {...attrs}><p>{site.settings.copyright[locale]}</p><p><a href="/en">EN</a> · <a href="/zh">中文</a> · <a href="/sitemap.xml">Sitemap</a></p></div>
  if (attrs.href?.startsWith('mailto:')) return <a {...attrs} href={`mailto:${site.settings.email}`}>{site.settings.email}</a>
  if (attrs.href?.startsWith('tel:')) return <a {...attrs} href={`tel:${site.settings.phone}`}>{site.settings.phone}</a>
  if (attrs.className === 'zc-products') return <div className="zc-products">{site.products.map((product, index) => <ProductCard key={product.id} product={product} locale={locale} index={index} />)}</div>
  if (attrs.className?.split(' ').includes('zc-resources')) return <div {...attrs}>{site.articles.map(article => <Link className="zc-res" href={`/${locale}/articles/${article.slug}`} key={article.id}><h3>{article.title[locale]}</h3><p>{article.summary[locale]}</p><span className="zc-link">{locale === 'en' ? 'Read resource' : '阅读文章'} →</span></Link>)}</div>
  const children = ['table', 'thead', 'tbody', 'tr'].includes(node.tag) ? node.children.filter(child => typeof child !== 'string' || child.trim()) : node.children
  return createElement(node.tag, attrs, children.map((child, index) => <ThemeTree key={index} node={child} site={site} locale={locale} />))
}
export function ProductCard({ product, locale, index = 0 }: { product: Entry; locale: Locale; index?: number }) {
  const source = `/api/media/${product.cover}`
  const image = process.env.NETLIFY === 'true' ? `/.netlify/images?url=${encodeURIComponent(source)}&w=640&fit=cover` : source
  const srcSet = process.env.NETLIFY === 'true' ? [320, 640, 960].map(width => `/.netlify/images?url=${encodeURIComponent(source)}&w=${width}&fit=cover ${width}w`).join(', ') : undefined
  return <Link className="zc-card zc-card--family" href={`/${locale}/products/${product.slug}`}>
    <div className="zc-media">{product.cover ? <img src={image} srcSet={srcSet} sizes="(max-width: 700px) 100vw, 33vw" alt={product.title[locale]} loading="lazy" width={640} height={480} /> : <><div className={`zc-product-drawing zc-product-drawing--${index % 3}`} aria-hidden="true"><span /><span /><span /></div><span className="zc-media__tag">{locale === 'en' ? 'Product illustration · photo pending' : '产品示意 · 实拍图待补充'}</span></>}</div>
    <div className="zc-card__body"><h3 className="zc-card__title">{product.title[locale]} <span className="zc-card__idx">{String(index + 1).padStart(2, '0')}</span></h3><p className="zc-card__text">{product.summary[locale]}</p><ul className="zc-specs">{product.specifications.map((specification, index) => <li key={index}>{specification.value[locale]}</li>)}</ul><div className="zc-card__foot"><span className="zc-card__spec">UHMWPE</span><span className="zc-link">{locale === 'en' ? 'View family' : '查看产品'} →</span></div></div>
  </Link>
}
function CategoryNav({ categories, parentId, locale, seen = new Set<string>() }: { categories: Category[]; parentId: string | null; locale: Locale; seen?: Set<string> }) {
  return <ul>{categories.filter(category => category.parentId === parentId && category.showInNav && !seen.has(category.id)).map(category => <li key={category.id}><Link href={category.kind === 'page' ? `/${locale}/${category.slug}` : `/${locale}/category/${category.slug}`}>{category.name[locale]}</Link><CategoryNav categories={categories} parentId={category.id} locale={locale} seen={new Set([...seen, category.id])} /></li>)}</ul>
}
export function SiteHeader({ site, locale, preview }: { site: SiteData; locale: Locale; preview: boolean }) {
  return <>
    <a className="zc-skip" href="#main-content">{locale === 'en' ? 'Skip to content' : '跳至正文'}</a>
    {preview && <div className="zc-preview">{locale === 'en' ? 'ZHONGCHEN · Read-only migration preview. Product photos and company claims await owner approval.' : '众晨 · 迁移预览（只读）。产品实拍及企业宣传数据待客户确认。'} <Link href="/admin">CMS ↗</Link></div>}
    <ThemeTree node={site.home[locale].header} site={site} locale={locale} />
    <details className="zc-mobile-nav"><summary>{locale === 'en' ? 'Explore / Menu' : '浏览 / 导航'}</summary><nav><Link href={`/${locale}`}>{locale === 'en' ? 'Home' : '首页'}</Link><Link href={`/${locale}/products`}>{locale === 'en' ? 'Products' : '产品中心'}</Link><Link href={`/${locale}/applications`}>{locale === 'en' ? 'Applications' : '应用行业'}</Link><Link href={`/${locale}/capability`}>{locale === 'en' ? 'Capability & Quality' : '能力与质量'}</Link><Link href={`/${locale}/material`}>{locale === 'en' ? 'Material Data' : '材料数据'}</Link><Link href={`/${locale}/articles`}>{locale === 'en' ? 'Resources' : '技术文章'}</Link><Link href={`/${locale}/quote`}>{locale === 'en' ? 'Drawings & Documents' : '图纸与文件'}</Link><Link href={`/${locale}/contact`}>{locale === 'en' ? 'Contact' : '联系我们'}</Link><CategoryNav categories={site.categories} parentId={null} locale={locale} /></nav></details>
    {site.categories.some(category => category.showInNav) && <nav className="zc-category-nav" aria-label="Categories"><CategoryNav categories={site.categories} parentId={null} locale={locale} /></nav>}
  </>
}
export function SiteFooter({ site, locale }: { site: SiteData; locale: Locale }) {
  return <>
    <ThemeTree node={site.home[locale].footer} site={site} locale={locale} />
    {(site.settings.icp || site.settings.address[locale]) && <div className="zc-home__wrap zc-legal">{site.settings.address[locale]} · {site.settings.icp}</div>}
  </>
}
export function SiteShell({ site, locale, children, preview, page = 'home', banner = null }: { site: SiteData; locale: Locale; children: ReactNode; preview: boolean; page?: CompositionPageId; banner?: ReactNode }) {
  return <div className="zc-home" lang={locale === 'zh' ? 'zh-CN' : 'en'} data-template-id={composition.manifest.id} data-template-page={page}>
    <CompositionView nodes={composition.trees[page]} slots={{
      header: <SiteHeader site={site} locale={locale} preview={preview} />,
      banner,
      context: children,
      footer: <SiteFooter site={site} locale={locale} />,
    }} />
  </div>
}
