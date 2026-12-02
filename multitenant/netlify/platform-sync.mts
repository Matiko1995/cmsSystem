export default async () => {
  const endpoint = process.env.CMS_PLATFORM_ORIGIN
  const secret = process.env.CMS_CRON_SECRET
  if (!endpoint || !secret) throw new Error('Configure platform origin and scheduler secret')
  const response = await fetch(new URL('/api/sync/scheduled', endpoint), { method: 'POST', headers: { Authorization: `Bearer ${secret}` }, signal: AbortSignal.timeout(20000) })
  if (!response.ok) throw new Error(`Synchronization scheduler returned ${response.status}`)
}
export const config = { schedule: '* * * * *' }
