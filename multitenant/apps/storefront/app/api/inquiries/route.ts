import { createHash } from 'node:crypto'
import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { resolveTenant, previewMode } from '@cms/tenant'
import { jsonBody, checkOrigin, apiError, HttpError } from '@cms/auth'
import { withTenant, table, database } from '@cms/db'
import { deliverForm } from '@cms/forms'
import { getSite } from '@cms/repository'

export const runtime = 'nodejs'
export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    if (previewMode()) throw new HttpError(503, 'Preview only: inquiry has not been sent / 预览模式未发送')
    const data = z.object({ name: z.string().min(1).max(100), email: z.email().max(254), company: z.string().max(200), country:z.string().max(100).default(''),interest:z.string().max(160).default(''),message: z.string().min(10).max(5000), consent: z.literal('yes'), website: z.string().max(200).default(''), locale: z.enum(['en','zh']) }).parse(await jsonBody(request))
    if (data.website) return Response.json({ ok: true })
    if (data.interest && data.interest !== 'other' && !(await getSite(tenant)).products.some(product=>product.slug===data.interest)) throw new HttpError(400,'Product interest is not available on this site')
    const bucket = createHash('sha256').update(`${tenant.id}:${data.email.toLowerCase()}`).digest('hex')
    const limit = await database().execute(sql`select platform.consume_rate_limit(${`inquiry:${bucket}`}, 5, 3600) as allowed`)
    if (!limit[0]?.allowed) throw new HttpError(429, 'Too many inquiries. Please try later / 请稍后再试')
    const id = crypto.randomUUID()
    await withTenant(tenant, null, transaction => transaction.execute(sql`insert into ${table(tenant, 'inquiries')}(id, data) values (${id}::uuid, ${JSON.stringify({ ...data, netlifyStatus: 'pending' })}::jsonb)`))
    const delivery = await deliverForm(tenant, id, data)
    return Response.json({ ok: true, delivery })
  } catch (error) { return apiError(error) }
}
