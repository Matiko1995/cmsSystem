import 'server-only'
import { getStore } from '@netlify/blobs'
import type { Tenant } from './types'

export function mediaStore(tenant: Tenant) {
  const name = `tenant-${tenant.id}`
  if (process.env.NETLIFY_SITE_ID && process.env.NETLIFY_BLOBS_TOKEN) return getStore({ name, siteID: process.env.NETLIFY_SITE_ID, token: process.env.NETLIFY_BLOBS_TOKEN, consistency: 'strong' })
  return getStore({ name, consistency: 'strong' })
}
export function sniffMime(data: Buffer) {
  if (data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png'
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return 'image/jpeg'
  if (data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') return 'image/webp'
  if (data.toString('ascii', 0, 5) === '%PDF-') return 'application/pdf'
  return null
}
