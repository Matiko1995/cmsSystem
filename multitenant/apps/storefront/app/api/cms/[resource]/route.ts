import { z } from 'zod'
import { after } from 'next/server'
import { sql } from 'drizzle-orm'
import { resolveTenant } from '@cms/tenant'
import { requireMember, checkOrigin, jsonBody, apiError, HttpError } from '@cms/auth'
import { adminData, saveEntry, deleteEntry } from '@cms/repository'
import { withTenant, table } from '@cms/db'
import { contentKinds, entrySchema, categorySchema, settingsSchema, type ContentKind, type TreeNode } from '@cms/types'
import { notifyProductChange } from '@cms/webhook-sender'
import { blockMediaIds, checkContentBounds } from '@cms/content-media'
import { lockPublicImages } from '@cms/media-references'
import { isSiteTemplate } from '@cms/themes'

const nodeSchema: z.ZodType<TreeNode> = z.lazy(() => z.object({ tag: z.string().max(20), attrs: z.record(z.string(), z.string().max(2000)), children: z.array(z.union([z.string().max(20000), nodeSchema])).max(500) }))
const homeSchema = z.object({ en: z.object({ version: z.literal(1), header: nodeSchema, footer: nodeSchema, blocks: z.array(z.object({ id: z.string(), type: z.enum(['hero','products','editorial']), tree: nodeSchema })).max(30) }), zh: z.object({ version: z.literal(1), header: nodeSchema, footer: nodeSchema, blocks: z.array(z.object({ id: z.string(), type: z.enum(['hero','products','editorial']), tree: nodeSchema })).max(30) }) })
export const runtime = 'nodejs'
export async function GET() {
  try { const tenant = await resolveTenant(); const user = await requireMember(tenant); return Response.json(await adminData(tenant, user.id), { headers: { 'Cache-Control': 'private, no-store' } }) } catch (error) { return apiError(error) }
}
export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const user = await requireMember(tenant)
    const { resource } = await context.params
    const input = await jsonBody(request)
    try { checkContentBounds(input) } catch { throw new HttpError(400, '页面区块过大或层级过深') }
    if (contentKinds.includes(resource as ContentKind)) {
      const parsed = entrySchema.parse(input)
      if (resource !== 'products' && parsed.variants.length) throw new HttpError(400, '只有产品可以设置型号变体')
      const entry = await saveEntry(tenant, user.id, resource as ContentKind, parsed)
      if (resource === 'products') after(() => notifyProductChange(tenant, user.id, entry.id))
      return Response.json(entry)
    }
    if (resource === 'settings') {
      const settings = settingsSchema.parse(input)
      await withTenant(tenant, user.id, async transaction => {
        await lockPublicImages(transaction, tenant, settings.logo ? [settings.logo] : [])
        await transaction.execute(sql`update ${table(tenant, 'site_settings')} set data = ${JSON.stringify(settings)}::jsonb, updated_at = now() where id = 1`)
      })
    } else if (resource === 'template') {
      const value = z.object({ template: z.string() }).strict().parse(input)
      if (!isSiteTemplate(value.template)) throw new HttpError(400, '模板不存在或尚未启用')
      if (tenant.theme !== 'zhongchen') throw new HttpError(400, '当前站点主题暂不支持切换这些模板')
      await withTenant(tenant, user.id, async transaction => {
        await transaction.execute(sql`select platform.set_tenant_template(${tenant.id}::uuid, ${value.template})`)
      })
    } else if (resource === 'home') {
      const home = homeSchema.parse(input)
      await withTenant(tenant, user.id, async transaction => {
        await lockPublicImages(transaction, tenant, blockMediaIds(home))
        await transaction.execute(sql`update ${table(tenant, 'site_settings')} set home = ${JSON.stringify(home)}::jsonb, updated_at = now() where id = 1`)
      })
    } else if (resource === 'categories') {
      const category = categorySchema.parse(input)
      const id = category.id || crypto.randomUUID()
      await withTenant(tenant, user.id, async transaction => {
        await transaction.execute(sql`select pg_advisory_xact_lock(hashtextextended(${tenant.id}, 0))`)
        if (category.parentId) {
          const parents = await transaction.execute(sql`with recursive ancestors as (select id, parent_id from ${table(tenant, 'categories')} where id = ${category.parentId}::uuid union select parent.id, parent.parent_id from ${table(tenant, 'categories')} parent join ancestors child on child.parent_id = parent.id) select id from ancestors`)
          if (!parents.length || parents.some(parent => parent.id === id)) throw new HttpError(400, '上级栏目无效或会形成循环')
        }
        await transaction.execute(sql`insert into ${table(tenant, 'categories')} (id, parent_id, slug, sort, data) values (${id}::uuid, ${category.parentId}::uuid, ${category.slug}, ${category.sort}, ${JSON.stringify({ ...category, id })}::jsonb) on conflict(id) do update set parent_id = excluded.parent_id, slug = excluded.slug, sort = excluded.sort, data = excluded.data`)
      })
    } else throw new HttpError(404, '接口不存在')
    return Response.json({ ok: true })
  } catch (error) { return apiError(error) }
}
export async function DELETE(request: Request, context: { params: Promise<{ resource: string }> }) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const user = await requireMember(tenant)
    const { resource } = await context.params
    const { id } = z.object({ id: z.uuid() }).parse(await jsonBody(request))
    if (contentKinds.includes(resource as ContentKind)) {
      await deleteEntry(tenant, user.id, resource as ContentKind, id)
      if (resource === 'products') after(() => notifyProductChange(tenant, user.id, id))
    }
    else if (resource === 'categories') await withTenant(tenant, user.id, transaction => transaction.execute(sql`delete from ${table(tenant, 'categories')} where id = ${id}::uuid`))
    else throw new HttpError(404, '接口不存在')
    return Response.json({ ok: true })
  } catch (error) { return apiError(error) }
}
