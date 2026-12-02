import 'server-only'
import { cache } from 'react'
import { sql } from 'drizzle-orm'
import { withTenant, table } from './db'
import { previewMode } from './tenant'
import { cleanHtml, richTextMediaIds } from './sanitize'
import seed from './seed/zhongchen.json'
import canghanSeed from './seed/canghan.json'
import { isTheme, themes } from './themes'
import { blockMediaIds, variantMediaIds } from './content-media'
import { lockPublicImages } from './media-references'
import type { Tenant, Entry, EntryInput, SiteData, ContentKind, Settings, Category, Media, Localized, HomeData } from './types'

export function entryFromRow(row: Record<string, unknown>): Entry {
  const payload = row.data as EntryInput
  return { ...payload, variants: payload.variants || [], id: String(row.id), revision: Number(row.revision), status: row.status as Entry['status'], slug: String(row.slug), createdAt: String(row.created_at), updatedAt: String(row.updated_at) }
}
export const getSite = cache(async (tenant: Tenant): Promise<SiteData> => {
  if (!isTheme(tenant.theme)) throw new Error('Unknown tenant theme')
  if (previewMode() || (tenant.id === themes[tenant.theme as keyof typeof themes]?.previewId && !process.env.CMS_DATABASE_URL)) return structuredClone(tenant.theme === 'canghan' ? canghanSeed : seed) as unknown as SiteData
  return withTenant(tenant, null, async transaction => {
    const settings = await transaction.execute(sql`select data, home from ${table(tenant, 'site_settings')} where id = 1`)
    if (!settings[0]) throw new Error('Tenant content has not been provisioned')
    const collections: Partial<Record<ContentKind, Entry[]>> = {}
    for (const kind of ['products', 'articles', 'pages'] as const) {
      const rows = await transaction.execute(sql`select * from ${table(tenant, kind)} where status = 'published' and deleted_at is null order by updated_at desc limit 500`)
      collections[kind] = rows.map(entryFromRow)
    }
    const categories = await transaction.execute(sql`select data from ${table(tenant, 'categories')} order by sort, id`)
    return { settings: settings[0].data as Settings, home: settings[0].home as Localized<HomeData>, categories: categories.map(row => row.data as Category), ...collections } as SiteData
  })
})
export async function adminData(tenant: Tenant, userId: string) {
  return withTenant(tenant, userId, async transaction => {
    const settings = await transaction.execute(sql`select data, home from ${table(tenant, 'site_settings')} where id = 1`)
    const result: Record<string, unknown> = { settings: settings[0]?.data, home: settings[0]?.home, template: tenant.template || 'zhongchen-industrial' }
    for (const kind of ['products', 'articles', 'pages'] as const) {
      result[kind] = (await transaction.execute(sql`select * from ${table(tenant, kind)} where deleted_at is null order by updated_at desc limit 1000`)).map(entryFromRow)
    }
    result.categories = (await transaction.execute(sql`select data from ${table(tenant, 'categories')} order by sort, id`)).map(row => row.data)
    result.media = await transaction.execute(sql`select id, blob_key as key, filename, mime_type as "mimeType", size, visibility, created_at as "createdAt" from ${table(tenant, 'media_assets')} order by created_at desc limit 500`)
    result.inquiries = await transaction.execute(sql`select id, data, created_at as "createdAt" from ${table(tenant, 'inquiries')} order by created_at desc limit 500`)
    return result
  })
}
export async function saveEntry(tenant: Tenant, userId: string, kind: ContentKind, input: EntryInput) {
  const data = structuredClone(input)
  data.body.en = cleanHtml(data.body.en)
  data.body.zh = cleanHtml(data.body.zh)
  return withTenant(tenant, userId, async transaction => {
    await lockPublicImages(transaction, tenant, [...(data.cover ? [data.cover] : []), ...variantMediaIds(data.variants), ...blockMediaIds(data.blocks), ...richTextMediaIds(data.body.en, data.body.zh)])
    const id = data.id || crypto.randomUUID()
    const rows = await transaction.execute(sql`insert into ${table(tenant, kind)} (id, slug, status, category_id, data) values (${id}::uuid, ${data.slug}, ${data.status}, ${data.categoryId}::uuid, ${JSON.stringify({ ...data, id })}::jsonb) on conflict (id) do update set slug = excluded.slug, status = excluded.status, category_id = excluded.category_id, data = excluded.data, revision = ${table(tenant, kind)}.revision + 1, updated_at = now() returning *`)
    return entryFromRow(rows[0])
  })
}
export async function deleteEntry(tenant: Tenant, userId: string, kind: ContentKind, id: string) {
  return withTenant(tenant, userId, transaction => transaction.execute(sql`update ${table(tenant, kind)} set deleted_at = now(), status = 'draft', category_id = null, revision = revision + 1, updated_at = now() where id = ${id}::uuid and deleted_at is null returning id`))
}
export async function getMedia(tenant: Tenant, id: string, userId: string | null): Promise<Media | null> {
  const rows = await withTenant(tenant, userId, transaction => transaction.execute(sql`select id, blob_key as key, filename, mime_type as "mimeType", size, visibility, created_at as "createdAt" from ${table(tenant, 'media_assets')} where id = ${id}::uuid`))
  return rows[0] as Media || null
}
