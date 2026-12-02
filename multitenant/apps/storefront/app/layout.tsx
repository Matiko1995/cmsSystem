import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import { enterpriseTemplateEnabled, resolveTenant } from '@cms/tenant'
import { themeConfig } from '@cms/themes'
import './site.css'
import '@cms/ui/rich-content.css'

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = (await headers()).get('x-cms-locale') || 'en'
  const tenant = await resolveTenant()
  const admin = (await headers()).get('x-cms-admin') === 'yes'
  const styles = enterpriseTemplateEnabled(tenant) ? ['/template-assets/css/tokens.css', '/template-assets/css/site.css', '/template-assets/css/responsive.css'] : themeConfig(tenant.theme).styles
  return <html lang={locale}><head>{!admin && styles.map(href => <link key={href} rel="stylesheet" href={href} />)}</head><body>{children}</body></html>
}
