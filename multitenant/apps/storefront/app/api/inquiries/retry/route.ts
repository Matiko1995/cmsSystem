import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { resolveTenant } from '@cms/tenant'
import { requireMember, checkOrigin, jsonBody, apiError, HttpError } from '@cms/auth'
import { withTenant, table } from '@cms/db'
import { deliverForm } from '@cms/forms'

export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const member = await requireMember(tenant)
    const { id } = z.object({ id: z.uuid() }).parse(await jsonBody(request))
    const rows = await withTenant(tenant, member.id, transaction => transaction.execute(sql`select data from ${table(tenant, 'inquiries')} where id = ${id}::uuid`))
    if (!rows[0]) throw new HttpError(404, '询盘不存在')
    const data = rows[0].data as Record<string, string>
    if (data.netlifyStatus === 'sent') return Response.json({ ok: true, delivery: 'sent' })
    return Response.json({ ok: true, delivery: await deliverForm(tenant, id, data) })
  } catch (error) { return apiError(error) }
}
