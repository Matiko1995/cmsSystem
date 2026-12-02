import 'server-only'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import manifest from './seed/canghan-media.json'
import { previewMode } from './tenant'
import type { Tenant } from './types'

export function previewMedia(tenant: Tenant) {
  if (!previewMode() || tenant.theme !== 'canghan') return []
  return manifest.assetFiles.map(asset => ({ ...asset, key: `seed/${asset.id}`, visibility: 'public' as const, createdAt: '2026-09-04T02:59:01.000Z' }))
}
export async function previewImage(tenant: Tenant, id: string) {
  const asset = previewMedia(tenant).find(item => item.id === id)
  if (!asset) return null
  for (const root of [process.cwd(), path.resolve(process.cwd(), 'apps/storefront')]) {
    try { return { asset, bytes: await readFile(path.join(root, 'server-assets/canghan', asset.filename)) } }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
  }
  throw new Error('Preview image bundle is missing')
}
