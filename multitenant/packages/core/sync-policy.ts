import { createHash, createHmac, timingSafeEqual } from 'node:crypto'

export type Snapshot = { status: string; revision?: number; consentId?: string; consentVersion?: number; data?: Record<string, unknown> }
export type Rules = { terms: string[]; categories: Record<string, string> }
export function constantEqual(first: string, second: string) {
  return timingSafeEqual(createHash('sha256').update(first).digest(), createHash('sha256').update(second).digest())
}
export function verifyWebhook(raw: Buffer, timestamp: string, signature: string, secrets: string[], now = Date.now()) {
  if (!/^\d{10}$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300 || !/^[a-f0-9]{64}$/.test(signature)) return false
  return secrets.some(secret => secret.length >= 32 && constantEqual(createHmac('sha256', secret).update(`${timestamp}.`).update(raw).digest('hex'), signature))
}
export function moderate(snapshot: Snapshot, rules: Rules) {
  if (snapshot.status !== 'published') return { status: 'withdrawn', category: null, fingerprint: null, reason: 'source or authorization inactive' }
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/<[^>]*>/g, '').replace(/[\u200b-\u200d\ufeff]/g, '')
  const plain = normalize(JSON.stringify(snapshot.data || {}))
  const flagged = rules.terms.some(term => plain.includes(normalize(term)))
  const category = rules.categories[String(snapshot.data?.categoryId || '')] || null
  const identity = JSON.stringify({ title: snapshot.data?.title, specifications: snapshot.data?.specifications, variants: snapshot.data?.variants })
  const fingerprint = createHash('sha256').update(normalize(identity)).digest('hex')
  const hasTitle = typeof snapshot.data?.title === 'object' && snapshot.data.title !== null && Object.values(snapshot.data.title).some(value => typeof value === 'string' && value.trim())
  return { status: flagged || !category || !hasTitle ? 'review' : 'published', category, fingerprint, reason: flagged ? 'prohibited term detected' : !hasTitle ? 'authorized title missing' : !category ? 'category mapping required' : 'passed automatic checks' }
}
