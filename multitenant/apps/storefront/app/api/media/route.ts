import { sql } from 'drizzle-orm'
import { resolveTenant } from '@cms/tenant'
import { requireMember, checkOrigin, boundedBody, apiError, HttpError } from '@cms/auth'
import { withTenant, table } from '@cms/db'
import { mediaStore, sniffMime } from '@cms/media'

export const runtime = 'nodejs'
export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const user = await requireMember(tenant)
    const bytes = await boundedBody(request, 10 * 1024 * 1024)
    const mimeType = sniffMime(bytes)
    if (!mimeType) throw new HttpError(400, '只支持经文件头校验的 PNG、JPEG、WebP、PDF；不接受 SVG/HTML')
    const filename = decodeURIComponent(request.headers.get('x-file-name') || 'upload').replace(/[\x00-\x1f/\\]/g, '_').slice(0, 180)
    const visibility = request.headers.get('x-visibility') === 'public' && mimeType.startsWith('image/') ? 'public' : 'private'
    const id = crypto.randomUUID()
    const key = `${visibility}/${id}`
    const store = mediaStore(tenant)
    await store.set(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), { metadata: { mimeType, tenantId: tenant.id } })
    try {
      await withTenant(tenant, user.id, transaction => transaction.execute(sql`insert into ${table(tenant, 'media_assets')}(id, blob_key, filename, mime_type, size, visibility) values (${id}::uuid, ${key}, ${filename}, ${mimeType}, ${bytes.length}, ${visibility})`))
    } catch (error) { await store.delete(key); throw error }
    return Response.json({ id, url: `/api/media/${id}`, visibility })
  } catch (error) { return apiError(error) }
}
