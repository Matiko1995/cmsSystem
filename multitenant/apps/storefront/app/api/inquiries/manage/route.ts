import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { resolveTenant } from '@cms/tenant'
import { requireMember, checkOrigin, jsonBody, apiError, HttpError } from '@cms/auth'
import { withTenant, table } from '@cms/db'

const updateSchema = z.object({
  id: z.uuid(),
  status: z.enum(['new', 'contacted', 'resolved', 'closed']),
  note: z.string().trim().max(5000),
}).strict()

export async function POST(request: Request) {
  try {
    checkOrigin(request)
    const tenant = await resolveTenant()
    const member = await requireMember(tenant)
    const { id, status, note } = updateSchema.parse(await jsonBody(request))
    const patch = { workflowStatus: status, internalNote: note, handledAt: new Date().toISOString(), handledBy: member.id }
    const rows = await withTenant(tenant, member.id, transaction => transaction.execute(sql`
      update ${table(tenant, 'inquiries')} set data = data || ${JSON.stringify(patch)}::jsonb
      where id = ${id}::uuid returning id
    `))
    if (!rows[0]) throw new HttpError(404, '询盘不存在')
    return Response.json({ ok: true })
  } catch (error) { return apiError(error) }
}
