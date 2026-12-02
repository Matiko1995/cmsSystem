import { after } from 'next/server'
import { z } from 'zod'
import { boundedBody, apiError, HttpError } from '@cms/auth'
import { verifyWebhook, enqueueEvent, runSyncBatch } from '@cms/sync'

export const runtime = 'nodejs'
export const maxDuration = 60
export async function POST(request: Request) {
  try {
    const raw = await boundedBody(request, 16000)
    let parsed: unknown
    try { parsed = JSON.parse(raw.toString()) } catch { throw new HttpError(400, 'Invalid JSON') }
    const event = z.object({ tenantId: z.uuid(), productId: z.uuid(), eventId: z.uuid() }).strict().parse(parsed)
    const configuration = z.record(z.string(), z.array(z.string().min(32))).parse(JSON.parse(process.env.CMS_WEBHOOK_SECRETS || '{}'))
    if (!verifyWebhook(raw, request.headers.get('x-cms-timestamp') || '', request.headers.get('x-cms-signature') || '', configuration[event.tenantId] || [])) throw new HttpError(401, 'Invalid or expired webhook signature')
    const queued = await enqueueEvent(event.tenantId, event.productId, event.eventId)
    if (queued[0]?.queued) after(async () => { await runSyncBatch() })
    return Response.json({ accepted: true, duplicate: !queued[0]?.queued }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error) }
}
