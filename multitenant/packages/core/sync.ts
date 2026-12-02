import 'server-only'
import { sql } from 'drizzle-orm'
import { database } from './db'
import { HttpError } from './auth'
import { constantEqual, moderate, type Snapshot, type Rules } from './sync-policy'
export { verifyWebhook } from './sync-policy'
async function syncDatabase() {
  const connection = database('sync')
  const role = await connection.execute(sql`select current_user as name from pg_roles where rolname = current_user and not rolbypassrls and not rolsuper`)
  if (role[0]?.name !== 'cms_sync') throw new Error('SYNC_DATABASE_URL must connect as cms_sync, never service_role or postgres')
  return connection
}
export async function scheduleSync() {
  return (await syncDatabase()).execute(sql`select platform.schedule_sync() as queued`)
}
export async function enqueueEvent(tenantId: string, productId: string, eventId: string) {
  return (await syncDatabase()).execute(sql`select platform.enqueue_event(${tenantId}::uuid, ${productId}::uuid, ${eventId}::uuid) as queued`)
}
export async function runSyncBatch() {
  const connection = await syncDatabase()
  const jobs = await connection.execute(sql`select * from platform.claim_jobs(10)`)
  for (const job of jobs) {
    const jobId = String(job.id)
    const lease = String(job.lease_token)
    const tenant = String(job.tenant_id)
    try {
      const exported = await connection.execute(sql`select platform.export_product(${tenant}::uuid, ${String(job.product_id)}::uuid, ${jobId}::uuid) as snapshot`)
      const snapshot = exported[0].snapshot as Snapshot
      const configured = await connection.execute(sql`select platform.sync_rules(${tenant}::uuid) as rules`)
      const decision = moderate(snapshot, configured[0].rules as Rules)
      await connection.execute(sql`select platform.finish_job(${jobId}::uuid, ${lease}::uuid, ${JSON.stringify(snapshot)}::jsonb, ${decision.status}, ${decision.category}, ${decision.fingerprint}, ${decision.reason})`)
    } catch {
      await connection.execute(sql`select platform.fail_job(${jobId}::uuid, ${lease}::uuid, 'worker failure; consult restricted service logs')`)
      console.error(`Sync job ${jobId} failed`)
    }
  }
  return jobs.length
}
export function requireCron(request: Request) {
  const secret = process.env.CMS_CRON_SECRET
  if (!secret || secret.length < 32) throw new HttpError(503, 'Scheduler is not configured')
  if (!constantEqual(request.headers.get('authorization') || '', `Bearer ${secret}`)) throw new HttpError(401, 'Invalid scheduler credentials')
}
