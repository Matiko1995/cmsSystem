import { createHash } from 'node:crypto'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { authClient, checkOrigin, jsonBody, apiError, HttpError, platformHostAllowed } from '@cms/auth'
import { database } from '@cms/db'
import { previewMode } from '@cms/tenant'

export const runtime = 'nodejs'
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  try {
    checkOrigin(request)
    if (!platformHostAllowed(request.headers.get('host'))) throw new HttpError(403, '平台域名不匹配')
    if (previewMode()) throw new HttpError(503, '只读预览未启用登录')
    const { action } = await context.params
    const client = await authClient()
    if (action === 'logout') { await client.auth.signOut(); return Response.json({ ok: true }) }
    if (action !== 'login') throw new HttpError(404, '接口不存在')
    const input = z.object({ email: z.email(), password: z.string().min(8).max(256) }).parse(await jsonBody(request))
    const key = createHash('sha256').update(input.email.toLowerCase()).digest('hex')
    const limit = await database().execute(sql`select platform.consume_rate_limit(${`login:${key}`}, 10, 900) as allowed`)
    if (!limit[0]?.allowed) throw new HttpError(429, '尝试次数过多')
    const { error } = await client.auth.signInWithPassword(input)
    if (error) throw new HttpError(401, '邮箱或密码不正确')
    return Response.json({ ok: true })
  } catch (error) { return apiError(error) }
}
