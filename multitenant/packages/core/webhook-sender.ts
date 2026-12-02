import 'server-only'
import { createHmac } from 'node:crypto'
import { sql } from 'drizzle-orm'
import { withTenant, table } from './db'
import type { Tenant } from './types'

export async function notifyProductChange(tenant: Tenant, userId: string, productId: string) {
  const origin = process.env.CMS_PLATFORM_ORIGIN
  const secrets = JSON.parse(process.env.CMS_WEBHOOK_SECRETS || '{}') as Record<string, string[]>
  const secret = secrets[tenant.id]?.[0]
  if (!origin || !secret || secret.length < 32) return
  try {
    const events = await withTenant(tenant, userId, transaction => transaction.execute(sql`select event_id from ${table(tenant, 'product_outbox')} where product_id = ${productId}::uuid order by id desc limit 1`))
    if (!events[0]) return
    const body = JSON.stringify({ tenantId: tenant.id, productId, eventId: events[0].event_id })
    const timestamp = String(Math.floor(Date.now() / 1000))
    const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex')
    const response = await fetch(new URL('/api/webhooks/products', origin), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-cms-timestamp': timestamp, 'x-cms-signature': signature }, body, signal: AbortSignal.timeout(8000) })
    if (!response.ok) console.error('Product webhook delivery failed; durable outbox will be reconciled by scheduler')
  } catch { console.error('Product webhook delivery failed; durable outbox retained') }
}
