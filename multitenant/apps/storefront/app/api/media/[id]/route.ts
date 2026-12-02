import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { resolveTenant, previewMode } from '@cms/tenant'
import { requireMember, currentUser, checkOrigin, apiError, HttpError } from '@cms/auth'
import { getMedia } from '@cms/repository'
import { withTenant, table } from '@cms/db'
import { mediaStore } from '@cms/media'
import { previewImage } from '@cms/preview-media'

export const runtime = 'nodejs'
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const tenant = await resolveTenant()
    const id = z.uuid().parse((await context.params).id)
    if (previewMode()) {
      const fixture = await previewImage(tenant,id)
      if (!fixture) throw new HttpError(404, '预览附件不存在')
      return new Response(new Uint8Array(fixture.bytes),{headers:{'Content-Type':fixture.asset.mimeType,'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff',Vary:'Host'}})
    }
    const user = await currentUser()
    const asset = await getMedia(tenant, id, user?.id || null)
    if (!asset) throw new HttpError(404, '附件不存在或无权访问')
    if (asset.visibility === 'private') await requireMember(tenant)
    const body = await mediaStore(tenant).get(asset.key, { type: 'arrayBuffer' })
    if (!body) throw new HttpError(404, '附件文件不存在')
    return new Response(body, { headers: { 'Content-Type': asset.mimeType, 'Content-Disposition': `${asset.mimeType.startsWith('image/') ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(asset.filename)}`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff', Vary: 'Cookie, Host' } })
  } catch (error) { return apiError(error) }
}
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const user = await requireMember(tenant)
    const id = z.uuid().parse((await context.params).id)
    const asset = await getMedia(tenant, id, user.id)
    if (!asset) throw new HttpError(404, '附件不存在')
    await withTenant(tenant, user.id, async transaction => {
      await transaction.execute(sql`select id from ${table(tenant, 'media_assets')} where id = ${id}::uuid for update`)
      const settings = await transaction.execute(sql`select id from ${table(tenant, 'site_settings')} where data->>'logo' = ${id} or jsonb_path_exists(home, '$.**."data-media-id" ? (@ == $media)', jsonb_build_object('media', ${id}::text))`)
      if (settings[0]) throw new HttpError(409, '此图片正在用于网站 Logo 或首页区块')
      for (const kind of ['products', 'articles', 'pages']) {
        const referenced = await transaction.execute(sql`select id from ${table(tenant, kind)} where deleted_at is null and (data->>'cover' = ${id} or jsonb_path_exists(data, '$.**."data-media-id" ? (@ == $media)', jsonb_build_object('media', ${id}::text)) or jsonb_path_exists(data, '$.variants[*].image ? (@ == $media)', jsonb_build_object('media', ${id}::text)) or position(${`src="/api/media/${id}"`} in coalesce(data->'body'->>'en', '')) > 0 or position(${`src="/api/media/${id}"`} in coalesce(data->'body'->>'zh', '')) > 0) limit 1`)
        if (referenced[0]) throw new HttpError(409, '附件仍被内容引用，请先移除封面、正文、变体图片或页面区块引用')
      }
      await transaction.execute(sql`delete from ${table(tenant, 'media_assets')} where id = ${id}::uuid`)
    })
    await mediaStore(tenant).delete(asset.key)
    return Response.json({ ok: true })
  } catch (error) { return apiError(error) }
}
