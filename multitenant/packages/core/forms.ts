import 'server-only'
import { sql } from 'drizzle-orm'
import { withTenant } from './db'
import type { Tenant } from './types'

export async function deliverForm(tenant: Tenant, inquiryId: string, data: Record<string, string>) {
  const origin = process.env.CMS_FORMS_ORIGIN
  let state = 'pending'
  if (origin) {
    try {
      const endpoint = new URL('/__forms.html', origin)
      if (endpoint.protocol !== 'https:') throw new Error('Forms endpoint must use HTTPS')
      const form = new URLSearchParams({ 'form-name': 'contact', 'tenant-id': tenant.id, 'inquiry-id': inquiryId, name: data.name, email: data.email, company: data.company, country:data.country || '',interest:data.interest || '',message: data.message, locale: data.locale, consent: data.consent, website: '' })
      const result = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form.toString(), signal: AbortSignal.timeout(8000), redirect: 'error' })
      state = result.ok ? 'sent' : 'failed'
    } catch { state = 'failed' }
  }
  await withTenant(tenant, null, transaction => transaction.execute(sql`select platform.mark_form_delivery(${tenant.id}::uuid, ${inquiryId}::uuid, ${state})`))
  return state
}
