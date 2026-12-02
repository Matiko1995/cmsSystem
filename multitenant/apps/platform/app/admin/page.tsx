import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { sql } from 'drizzle-orm'
import { previewMode } from '@cms/tenant'
import { currentUser, requirePlatformAdmin } from '@cms/auth'
import { withPlatform } from '@cms/db'
import { PlatformAdmin } from '@/components/platform-admin'

export const dynamic = 'force-dynamic'
export default async function Page() {
  const host = (await headers()).get('host')
  if (previewMode() && ['localhost:3200','127.0.0.1:3200'].includes(host || '')) return <PlatformAdmin initial={{ auth_users: [], tenants: [], tenant_domains: [], consent_agreements: [], catalog_products: [], category_mappings: [], moderation_rules: [], sync_jobs: [], audit_log: [] }} preview />
  if (!await currentUser()) redirect('/admin/login')
  const user = await requirePlatformAdmin()
  const result = await withPlatform(user.id, async transaction => {
    const records: Record<string, Record<string, unknown>[]> = {}
    for (const name of ['tenants','tenant_domains','consent_agreements','catalog_products','category_mappings','moderation_rules','sync_jobs','audit_log']) {
      records[name] = await transaction.execute(sql`select * from platform.${sql.identifier(name)} limit 500`)
    }
    records.auth_users = await transaction.execute(sql`select * from platform.list_auth_users()`)
    return records
  })
  return <PlatformAdmin initial={JSON.parse(JSON.stringify(result))} preview={false} />
}
