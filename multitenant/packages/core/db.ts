import 'server-only'
import postgres from 'postgres'
import { drizzle } from 'drizzle-orm/postgres-js'
import { sql } from 'drizzle-orm'
import type { Tenant } from './types'

const clients = new Map<string, ReturnType<typeof drizzle>>()
export function database(kind: 'web' | 'sync' = 'web') {
  const key = kind === 'web' ? 'CMS_DATABASE_URL' : 'SYNC_DATABASE_URL'
  if (!process.env[key]) throw new Error(`${key} is required`)
  if (!clients.has(kind)) clients.set(kind, drizzle(postgres(process.env[key]!, { prepare: false, max: 3, idle_timeout: 20, connect_timeout: 10 })))
  return clients.get(kind)!
}
export type Transaction = Parameters<Parameters<ReturnType<typeof database>['transaction']>[0]>[0]
export async function withTenant<T>(tenant: Tenant, userId: string | null, action: (transaction: Transaction) => Promise<T>) {
  if (!/^tenant_[a-f0-9]{32}$/.test(tenant.schema)) throw new Error('Invalid tenant schema')
  return database().transaction(async transaction => {
    const roles = await transaction.execute(sql`select current_user as name from pg_roles where rolname = current_user and not rolbypassrls and not rolsuper`)
    if (roles[0]?.name !== 'cms_web') throw new Error('CMS_DATABASE_URL must connect as the restricted cms_web role')
    await transaction.execute(sql`select set_config('app.tenant_id', ${tenant.id}, true), set_config('app.user_id', ${userId || ''}, true)`)
    return action(transaction)
  })
}
export async function withPlatform<T>(userId: string, action: (transaction: Transaction) => Promise<T>) {
  return database().transaction(async transaction => {
    const roles = await transaction.execute(sql`select current_user as name from pg_roles where rolname = current_user and not rolbypassrls and not rolsuper`)
    if (roles[0]?.name !== 'cms_web') throw new Error('Platform database must connect as cms_web')
    await transaction.execute(sql`select set_config('app.user_id', ${userId}, true)`)
    const access = await transaction.execute(sql`select platform.is_platform_admin() as allowed`)
    if (!access[0]?.allowed) throw new Error('Platform access denied')
    return action(transaction)
  })
}
export const table = (tenant: Tenant, name: string) => sql`${sql.identifier(tenant.schema)}.${sql.identifier(name)}`
