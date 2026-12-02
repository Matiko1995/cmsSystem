import { after } from 'next/server'
import { requireCron, scheduleSync, runSyncBatch } from '@cms/sync'
import { apiError } from '@cms/auth'

export const runtime = 'nodejs'
export const maxDuration = 60
export async function POST(request: Request) {
  try {
    requireCron(request)
    const jobs = await scheduleSync()
    after(async () => { await runSyncBatch() })
    return Response.json({ accepted: true, queued: jobs[0]?.queued || 0 }, { status: 202, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error) }
}
