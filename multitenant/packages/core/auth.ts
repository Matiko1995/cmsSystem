import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies, headers } from 'next/headers'
import { unstable_rethrow } from 'next/navigation'
import { sql } from 'drizzle-orm'
import { withTenant, withPlatform } from './db'
import { previewMode } from './tenant'
import type { Tenant } from './types'

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message) }
}
export async function authClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) throw new HttpError(503, '请先配置 Supabase 登录服务')
  const jar = await cookies()
  return createServerClient(url, key, {
    cookieOptions: { sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' },
    cookies: { getAll: () => jar.getAll(), setAll: values => { try { values.forEach(({ name, value, options }) => jar.set(name, value, options)) } catch {} } },
  })
}
export async function currentUser() {
  if (previewMode()) return null
  const { data, error } = await (await authClient()).auth.getUser()
  return error ? null : data.user
}
export async function requireMember(tenant: Tenant) {
  if (previewMode()) throw new HttpError(503, '当前为只读预览。连接 Supabase 后才能登录和保存。')
  const user = await currentUser()
  if (!user) throw new HttpError(401, '请先登录')
  const allowed = await withTenant(tenant, user.id, transaction => transaction.execute(sql`select platform.is_member(${tenant.id}::uuid) as allowed`))
  if (!allowed[0]?.allowed) throw new HttpError(403, '无权访问此客户的数据')
  return user
}
export async function requirePlatformAdmin() {
  const requestHost = (await headers()).get('host')
  if (!platformHostAllowed(requestHost)) throw new HttpError(403, '平台域名不匹配')
  const user = await currentUser()
  if (!user) throw new HttpError(401, '请使用平台管理员账号登录')
  try { await withPlatform(user.id, async () => undefined) } catch { throw new HttpError(403, '需要平台管理员权限') }
  return user
}
export function platformHostAllowed(requestHost: string | null) {
  if (requestHost === process.env.CMS_PLATFORM_HOST) return true
  return process.env.NODE_ENV === 'development' && (requestHost === 'localhost:3200' || requestHost === '127.0.0.1:3200')
}
export function checkOrigin(request: Request) {
  const origin = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!origin || new URL(origin).host !== host) throw new HttpError(403, '请求来源校验失败')
}
export async function boundedBody(request: Request, limit = 1024 * 1024) {
  const reader = request.body?.getReader()
  if (!reader) throw new HttpError(400, '请求内容为空')
  let size = 0
  const chunks: Uint8Array[] = []
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > limit) { await reader.cancel(); throw new HttpError(413, '请求内容过大') }
    chunks.push(value)
  }
  return Buffer.concat(chunks)
}
export async function jsonBody(request: Request) {
  try { return JSON.parse((await boundedBody(request)).toString('utf8')) as unknown } catch (error) {
    if (error instanceof HttpError) throw error
    throw new HttpError(400, 'JSON 格式错误')
  }
}
export function apiError(error: unknown) {
  unstable_rethrow(error)
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status })
  if (error && typeof error === 'object' && 'issues' in error) return Response.json({ error: '字段校验失败，请检查必填内容和格式', issues: error.issues }, { status: 400 })
  const cause = error && typeof error === 'object' && 'cause' in error ? error.cause : error
  if (cause && typeof cause === 'object' && 'code' in cause) {
    if (cause.code === '23505') return Response.json({ error: 'URL 标识或记录已存在，请使用不同的值' }, { status: 409 })
    if (cause.code === '23503') return Response.json({ error: '栏目或附件存在关联，请先处理引用内容' }, { status: 409 })
  }
  console.error({ event: 'cms_request_failed', type: error instanceof Error ? error.name : 'unknown', code: cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined })
  return Response.json({ error: '操作失败，请重试或查看服务端日志' }, { status: 500 })
}
