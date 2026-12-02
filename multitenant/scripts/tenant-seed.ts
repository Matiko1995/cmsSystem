import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { getStore } from '@netlify/blobs'
import { z } from 'zod'
import type postgres from 'postgres'
import { categorySchema, entrySchema, settingsSchema, type SiteData } from '../packages/core/types'
import { isTheme } from '../packages/core/themes'
import { blockMediaIds, checkContentBounds } from '../packages/core/content-media'

const root = path.resolve(import.meta.dirname, '..')
const assetSchema = z.object({ id: z.uuid(), filename: z.string().regex(/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i), mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']), size: z.number().int().positive(), sha256: z.string().regex(/^[a-f0-9]{64}$/) })

export async function loadTenantSeed(theme: string) {
  if (!isTheme(theme)) throw new Error('Theme must be zhongchen or canghan')
  const seed = JSON.parse(await readFile(path.join(root, 'packages/core/seed', `${theme}.json`), 'utf8')) as SiteData
  checkContentBounds(seed.home)
  settingsSchema.parse(seed.settings)
  seed.categories.forEach(category => categorySchema.parse(category))
  for (const kind of ['products', 'articles', 'pages'] as const) seed[kind].forEach(entry => { checkContentBounds(entry); entrySchema.parse(entry) })
  const assets = theme === 'canghan' ? z.object({ assetFiles: z.array(assetSchema) }).parse(JSON.parse(await readFile(path.join(root, 'packages/core/seed/canghan-media.json'), 'utf8'))).assetFiles : []
  const bytesById = new Map<string, Buffer>()
  for (const asset of assets) {
    const bytes = await readFile(path.join(root, 'apps/storefront/server-assets', theme, asset.filename))
    if (bytes.length !== asset.size || createHash('sha256').update(bytes).digest('hex') !== asset.sha256) throw new Error(`Asset checksum mismatch: ${asset.filename}`)
    bytesById.set(asset.id, bytes)
  }
  if (theme === 'canghan') {
    const references = [...blockMediaIds(seed.home), ...[...seed.products, ...seed.articles, ...seed.pages].flatMap(entry => [...blockMediaIds(entry.blocks), ...(entry.cover ? [entry.cover] : [])]), ...(seed.settings.logo ? [seed.settings.logo] : [])]
    if (references.some(id => !bytesById.has(id))) throw new Error('Seed references a missing tenant image')
  }
  return { seed, assets, bytesById, theme }
}

export async function seedTenant(connection: postgres.Sql, bundle: Awaited<ReturnType<typeof loadTenantSeed>>, options: { id: string; member: string; host: string; name: string; token: string; confirmSite?: string }) {
  const { seed, assets, bytesById, theme } = bundle
  const { id, member, host, name, token } = options
  const siteID = process.env.MIGRATION_NETLIFY_SITE_ID
  const blobToken = process.env.MIGRATION_NETLIFY_TOKEN
  if (assets.length && (!siteID || !blobToken || options.confirmSite !== siteID)) throw new Error('Provide MIGRATION_NETLIFY_SITE_ID, MIGRATION_NETLIFY_TOKEN and matching --confirm-site for this customer site')
  await connection.begin(async transaction => {
    await transaction`select pg_advisory_xact_lock(hashtextextended(${`provision:${id}`}, 0))`
    if ((await transaction`select id from platform.tenants where id = ${id}::uuid`).length) throw new Error('Tenant already exists; refusing to overwrite content or upload assets')
    if ((await transaction`select hostname from platform.tenant_domains where hostname = ${host}`).length) throw new Error('Domain already registered; refusing to overwrite')
    if (!(await transaction`select id from auth.users where id = ${member}::uuid`).length) throw new Error('Create the customer administrator in Supabase Auth first')
    const store = assets.length ? getStore({ name: `tenant-${id}`, siteID: siteID!, token: blobToken!, consistency: 'strong' }) : null
    for (const asset of assets) {
      const key = `seed/${theme}/${asset.sha256}/${asset.id}`
      const result = await store!.set(key, new Uint8Array(bytesById.get(asset.id)!).buffer, { onlyIfNew: true, metadata: { sha256: asset.sha256, tenantId: id, filename: asset.filename } })
      if (!result.modified) {
        const existing = await store!.get(key, { type: 'arrayBuffer' })
        if (!existing || createHash('sha256').update(Buffer.from(existing)).digest('hex') !== asset.sha256) throw new Error(`Existing blob differs; refusing to overwrite: ${asset.filename}`)
      }
    }
    const rows = await transaction`select platform.provision_tenant(${id}::uuid, ${name}, ${theme}) as schema`
    const schema = rows[0].schema as string
    if (schema !== `tenant_${id.replaceAll('-', '')}`) throw new Error('Unexpected tenant schema')
    await transaction`insert into platform.tenant_memberships(tenant_id, user_id) values (${id}::uuid, ${member}::uuid)`
    await transaction`insert into platform.tenant_domains(hostname, tenant_id, verification_token) values (${host}, ${id}::uuid, ${token})`
    for (const asset of assets) await transaction`insert into ${transaction(schema)}.${transaction('media_assets')} (id, blob_key, filename, mime_type, size, visibility) values (${asset.id}::uuid, ${`seed/${theme}/${asset.sha256}/${asset.id}`}, ${asset.filename}, ${asset.mimeType}, ${asset.size}, 'public')`
    await transaction`insert into ${transaction(schema)}.${transaction('site_settings')} (id, data, home) values (1, ${transaction.json(seed.settings)}, ${transaction.json(seed.home)})`
    for (const category of seed.categories) await transaction`insert into ${transaction(schema)}.${transaction('categories')} (id, parent_id, slug, sort, data) values (${category.id}::uuid, ${category.parentId}::uuid, ${category.slug}, ${category.sort}, ${transaction.json(category)})`
    for (const kind of ['products', 'articles', 'pages'] as const) for (const entry of seed[kind]) {
      await transaction`insert into ${transaction(schema)}.${transaction(kind)} (id, slug, status, category_id, data) values (${entry.id}::uuid, ${entry.slug}, ${entry.status}, ${entry.categoryId}::uuid, ${transaction.json(entry)})`
    }
  })
}
