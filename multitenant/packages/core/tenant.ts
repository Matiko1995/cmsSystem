import 'server-only'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { sql } from 'drizzle-orm'
import { cache } from 'react'
import { database } from './db'
import type { Tenant } from './types'
import { isTheme, themes } from './themes'

export function previewMode() { return process.env.CMS_MODE === 'preview' || (!process.env.CMS_MODE && process.env.NODE_ENV === 'development') }
function previewDeploymentHost(host: string) {
  const configured = process.env.CMS_PREVIEW_HOST?.toLowerCase()
  return host === (configured || 'cmssystem-h200.netlify.app')
}
export function normalizedHost(raw: string) {
  if (!raw || /[\s/@\\?#,]/.test(raw)) return null
  try { return new URL(`http://${raw}`).host.toLowerCase() } catch { return null }
}
export const resolveTenant = cache(async (): Promise<Tenant> => {
  const requestHeaders = await headers()
  const host = normalizedHost(requestHeaders.get('host') || '')
  if (!host) notFound()
  // Netlify Functions may not expose build-time environment values to the
  // runtime. Keep the dedicated preview hostname usable without database
  // secrets, while custom domains remain strictly database-backed.
  if (previewMode() || (previewDeploymentHost(host) && !process.env.CMS_DATABASE_URL)) {
    const localThemes: Record<string, { id: string; name: string; theme: string; template?: string }> = {
      'localhost:3100': { id: '00000000-0000-4000-8000-000000000001', name: '众晨', theme: 'zhongchen', template: process.env.CMS_ZHONGCHEN_TEMPLATE || 'zhongchen-industrial' },
      '127.0.0.1:3100': { id: '00000000-0000-4000-8000-000000000001', name: '众晨', theme: 'zhongchen', template: process.env.CMS_ZHONGCHEN_TEMPLATE || 'zhongchen-industrial' },
      '[::1]:3100': { id: '00000000-0000-4000-8000-000000000001', name: '众晨', theme: 'zhongchen', template: process.env.CMS_ZHONGCHEN_TEMPLATE || 'zhongchen-industrial' },
      'canghan.localhost:3100': { id: '00000000-0000-4000-8000-000000000002', name: 'CANGHAN', theme: 'canghan' },
    }
    const requestedTheme = process.env.CMS_PREVIEW_THEME || 'zhongchen'
    if (!isTheme(requestedTheme)) notFound()
    const local = localThemes[host]
    if (!local && !(process.env.CMS_ALLOW_PREVIEW_DEPLOY === 'true' && host === process.env.CMS_PREVIEW_HOST) && !previewDeploymentHost(host)) notFound()
    const preview = local || { id: themes[requestedTheme].previewId, name: themes[requestedTheme].name, theme: requestedTheme }
    return { ...preview, schema: `tenant_${preview.id.replaceAll('-', '')}`, host, origin: `${local ? 'http' : 'https'}://${host}` }
  }
  const result = await database().execute(sql`select * from platform.resolve_domain(${host})`)
  if (!result[0]) notFound()
  if (!isTheme(String(result[0].theme))) notFound()
  const allowed = process.env.CMS_ALLOWED_TENANT_IDS?.split(',').map(value => value.trim()).filter(Boolean)
  if (allowed?.length && !allowed.includes(String(result[0].id))) notFound()
  const theme = String(result[0].theme)
  const template = typeof result[0].template === 'string' ? result[0].template : theme === 'zhongchen' ? process.env.CMS_ZHONGCHEN_TEMPLATE || 'zhongchen-industrial' : 'legacy'
  const hostname = new URL(`http://${host}`).hostname
  const local = hostname === 'localhost' || hostname.endsWith('.localhost') || hostname === '127.0.0.1' || hostname === '[::1]'
  return { id: String(result[0].id), schema: String(result[0].schema_name), name: String(result[0].name), host, origin: `${local ? 'http' : 'https'}://${host}`, theme, template }
})

export function enterpriseTemplateEnabled(tenant: Pick<Tenant, 'theme' | 'template'>) {
  return tenant.theme === 'zhongchen' && tenant.template === 'enterprise-standard'
}

export function zhongchenTemplateEnabled(tenant: Pick<Tenant, 'theme' | 'template'>) {
  return tenant.theme === 'zhongchen' && tenant.template === 'zhongchen-industrial'
}
