import type { MetadataRoute } from 'next'
import { enterpriseTemplateEnabled, resolveTenant, previewMode, zhongchenTemplateEnabled } from '@cms/tenant'
import { getSite } from '@cms/repository'
import { themeConfig, publicPath } from '@cms/themes'
export const dynamic = 'force-dynamic'
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tenant = await resolveTenant()
  if (previewMode()) return []
  const site = await getSite(tenant)
  if (enterpriseTemplateEnabled(tenant)) {
    const locales = (site.settings.availableLocales || ['en', 'zh']).filter(locale => locale === 'en' || locale === 'zh')
    return locales.flatMap(locale => ['', '/products', ...(site.articles.length ? ['/articles'] : []), '/contact', ...site.products.map(entry => `/products/${entry.slug}`), ...site.articles.map(entry => `/articles/${entry.slug}`), ...site.pages.map(entry => `/${entry.slug}`), ...site.categories.filter(category => category.kind === 'list').map(category => `/category/${category.slug}`)].map(path => ({ url: `${tenant.origin}/${locale}${path}` })))
  }
  const customSections = zhongchenTemplateEnabled(tenant) ? ['/applications', '/capability', '/material', '/process', '/quote'] : []
  return themeConfig(tenant.theme).locales.flatMap(locale => ['', '/products', ...(tenant.theme==='canghan'&&!site.articles.length?[]:['/articles']), '/contact', ...customSections, ...site.products.map(entry => `/products/${entry.slug}`), ...site.articles.map(entry => `/articles/${entry.slug}`), ...site.pages.map(entry => `/${entry.slug}`), ...site.categories.filter(category => category.kind === 'list').map(category => `/category/${category.slug}`)].map(path => ({ url: `${tenant.origin}${publicPath(tenant.theme,locale,path)}` })))
}
