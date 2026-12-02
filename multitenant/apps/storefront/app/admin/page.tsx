import { redirect } from 'next/navigation'
import { resolveTenant, previewMode } from '@cms/tenant'
import { getSite, adminData } from '@cms/repository'
import { currentUser, requireMember } from '@cms/auth'
import { Admin } from '@/components/admin'
import type { SiteData, Media } from '@cms/types'
import '@cms/ui/admin.css'
import { previewMedia } from '@cms/preview-media'

export const dynamic = 'force-dynamic'
export async function generateMetadata() { const tenant = await resolveTenant(); return { title: `${tenant.name} · 内容管理`, robots: { index: false, follow: false } } }
export default async function AdminPage() {
  const tenant = await resolveTenant()
  if (previewMode()) return <Admin theme={tenant.theme} initial={{ ...await getSite(tenant), template: tenant.template || 'zhongchen-industrial', media: previewMedia(tenant), inquiries: [] }} preview />
  if (!await currentUser()) redirect('/admin/login')
  const member = await requireMember(tenant)
  const data = await adminData(tenant, member.id)
  return <Admin theme={tenant.theme} initial={data as unknown as SiteData & { template: string; media: Media[]; inquiries: [] }} preview={false} />
}
