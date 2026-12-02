import { headers } from 'next/headers'
import Link from 'next/link'
import { enterpriseTemplateEnabled, resolveTenant, previewMode, zhongchenTemplateEnabled } from '@cms/tenant'
import { getSite } from '@cms/repository'
import { enterpriseContextFor } from '@/components/enterprise-standard'
import { TemplateView } from '../../../packages/template-kit/view'
import rawBundle from '../../../templates/.generated/enterprise-standard.json'
import type { TemplatePackage } from '../../../packages/template-kit/contracts'
import { SiteShell } from '@/components/theme'

export default async function NotFound() {
  const tenant = await resolveTenant()
  if (zhongchenTemplateEnabled(tenant)) {
    const site = await getSite(tenant)
    const locale = (await headers()).get('x-cms-locale')?.startsWith('zh') ? 'zh' : 'en'
    return <SiteShell site={site} locale={locale} preview={previewMode()} page="notFound">
      <section className="zc-error"><p>404 / {site.settings.siteName}</p><h1>{locale === 'zh' ? '页面不存在' : 'Page not found'}</h1><Link href={`/${locale}`}>{locale === 'zh' ? '返回首页 →' : 'Return home →'}</Link></section>
    </SiteShell>
  }
  if (enterpriseTemplateEnabled(tenant)) {
    const site = await getSite(tenant)
    const locale = (await headers()).get('x-cms-locale')?.startsWith('zh') ? 'zh' : 'en'
    const context = enterpriseContextFor(site, tenant, locale, [], {}, previewMode())
    if (context) {
      context.pageId = 'notFound'
      context.page = { title: context.copy.notFoundTitle, description: context.copy.notFoundDescription, kicker: '404' }
      const bundle = rawBundle as TemplatePackage
      const settings = { ...bundle.settings, showNews: site.articles.length > 0, showSolutions: false, showPreviewNotice: previewMode() }
      return <><meta name="robots" content="noindex, nofollow" /><TemplateView nodes={bundle.trees.notFound} context={context} settings={settings} /></>
    }
  }
  return <main className="zc-error"><p>404 / ZCUHMWPE</p><h1>Page not found · 页面不存在</h1><p>The page or tenant domain is not available.</p><Link href="/en">Return home / 返回首页 →</Link></main>
}
