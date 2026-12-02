import type { MetadataRoute } from 'next'
import { resolveTenant, previewMode } from '@cms/tenant'
export const dynamic = 'force-dynamic'
export default async function robots(): Promise<MetadataRoute.Robots> {
  const tenant = await resolveTenant()
  return { rules: { userAgent: '*', allow: previewMode() ? undefined : '/', disallow: previewMode() ? '/' : ['/admin', '/api/'] }, sitemap: previewMode() ? undefined : `${tenant.origin}/sitemap.xml` }
}
