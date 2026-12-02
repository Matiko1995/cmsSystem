import 'server-only'
import { sql } from 'drizzle-orm'
import { table, type Transaction } from './db'
import type { Tenant } from './types'
import { HttpError } from './auth'

export async function lockPublicImages(transaction: Transaction, tenant: Tenant, ids: string[]) {
  for (const id of [...new Set(ids)].sort()) {
    const rows = await transaction.execute(sql`select id from ${table(tenant, 'media_assets')} where id = ${id}::uuid and visibility = 'public' and mime_type in ('image/png', 'image/jpeg', 'image/webp') for share`)
    if (!rows[0]) throw new HttpError(400, '页面引用的图片必须是当前客户的公开图片')
  }
}
