import { sql } from 'drizzle-orm'
import { database } from '@cms/db'
import { previewMode } from '@cms/tenant'
import { apiError } from '@cms/auth'
export const dynamic = 'force-dynamic'
export async function GET() {
  try {
    const products = previewMode() ? [] : await database().execute(sql`select * from platform.visible_catalog()`)
    return Response.json({ products }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) { return apiError(error) }
}
