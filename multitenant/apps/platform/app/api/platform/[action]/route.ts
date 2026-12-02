import { z } from 'zod'
import { sql } from 'drizzle-orm'
import { randomBytes, randomUUID } from 'node:crypto'
import { resolveTxt } from 'node:dns/promises'
import { checkOrigin, requirePlatformAdmin, jsonBody, apiError, HttpError } from '@cms/auth'
import { withPlatform } from '@cms/db'

export const runtime = 'nodejs'
export async function POST(request: Request, context: { params: Promise<{ action: string }> }) {
  try {
    checkOrigin(request)
    const user = await requirePlatformAdmin()
    const { action } = await context.params
    const input = await jsonBody(request)
    const result = await withPlatform(user.id, async transaction => {
      if (action === 'consent') {
        const consent = z.object({ tenantId: z.uuid(), signedBy: z.string().min(1).max(200), evidenceReference: z.string().min(1).max(1000), evidenceSha256: z.string().regex(/^[a-f0-9]{64}$/), signedAt: z.iso.datetime(), validUntil: z.iso.datetime(), allowedFields: z.array(z.enum(['title','summary','body','specifications','variants','seo','categoryId','slug'])).min(1), productIds: z.array(z.uuid()).max(10000).nullable() }).parse(input)
        await transaction.execute(sql`select platform.grant_consent(${consent.tenantId}::uuid, ${consent.signedBy}, ${consent.evidenceReference}, ${consent.evidenceSha256}, ${consent.signedAt}::timestamptz, ${consent.validUntil}::timestamptz, array(select jsonb_array_elements_text(${JSON.stringify(consent.allowedFields)}::jsonb)), case when ${consent.productIds === null} then null::uuid[] else array(select jsonb_array_elements_text(${JSON.stringify(consent.productIds || [])}::jsonb)::uuid) end)`)
      } else if (action === 'revoke') {
        const value = z.object({ tenantId: z.uuid() }).parse(input)
        await transaction.execute(sql`select platform.revoke_consent(${value.tenantId}::uuid)`)
      } else if (action === 'mapping') {
        const value = z.object({ tenantId: z.uuid(), sourceCategoryId: z.uuid(), targetCategory: z.string().min(1).max(200) }).parse(input)
        await transaction.execute(sql`select platform.set_category_mapping(${value.tenantId}::uuid, ${value.sourceCategoryId}::uuid, ${value.targetCategory})`)
      } else if (action === 'moderation') {
        const value = z.object({ term: z.string().min(1).max(100), active: z.boolean() }).parse(input)
        await transaction.execute(sql`select platform.set_moderation_term(${value.term.normalize('NFKC')}, ${value.active})`)
      } else if (action === 'tenant-create') {
        const value = z.object({ name: z.string().trim().min(1).max(120), memberId: z.uuid(), template: z.enum(['zhongchen-industrial','enterprise-standard']), mode: z.enum(['local','domain']), host: z.string().trim().min(1).max(253) }).parse(input)
        let host: string
        if (value.mode === 'local') {
          const slug = value.host.toLowerCase().replace(/\.localhost(?::\d+)?$/, '').replace(/[^a-z0-9-]/g, '').replace(/^-+|-+$/g, '')
          if (!slug || slug.length > 63) throw new HttpError(400, '本地访问标识只能使用字母、数字和连字符')
          host = `${slug}.localhost:3100`
        } else {
          host = value.host.toLowerCase().replace(/\.$/, '')
          if (host.includes('://') || host.includes('/') || host.includes('@') || host.includes(':') || !/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) throw new HttpError(400, '请输入不含协议和路径的正式域名，例如 cms.example.com')
        }
        const tenantId = randomUUID()
        const token = `cms-${randomBytes(24).toString('hex')}`
        const settings = { siteName: value.name, logo: null, tagline: { en: '', zh: '' }, email: '', phone: '', whatsapp: '', address: { en: '', zh: '' }, icp: '', copyright: { en: '', zh: '' }, seo: { en: { title: value.name, description: '', keywords: '' }, zh: { title: value.name, description: '', keywords: '' } }, availableLocales: ['en','zh'] }
        const page = { version: 1, header: { tag: 'header', attrs: {}, children: [] }, footer: { tag: 'footer', attrs: {}, children: [] }, blocks: [] }
        await transaction.execute(sql`select platform.onboard_tenant(${tenantId}::uuid, ${value.name}, 'zhongchen', ${value.template}, ${value.memberId}::uuid, ${host}, ${token}, ${JSON.stringify(settings)}::jsonb, ${JSON.stringify({ en: page, zh: page })}::jsonb, ${value.mode === 'local'})`)
        return { tenantId, host, token, mode: value.mode }
      } else if (action === 'domain-verify') {
        const value = z.object({ host: z.string().trim().min(1).max(253) }).parse(input)
        if (value.host.includes(':') || value.host.endsWith('.localhost')) throw new HttpError(400, '本地域名无需 DNS 验证')
        const domains = await transaction.execute(sql`select verification_token from platform.tenant_domains where hostname = ${value.host.toLowerCase()} and verified_at is null`)
        const token = String(domains[0]?.verification_token || '')
        if (!token) throw new HttpError(404, '没有找到待验证域名')
        let records: string[][]
        try { records = await resolveTxt(`_cms-verify.${value.host.toLowerCase()}`) } catch { throw new HttpError(400, '尚未读取到 DNS TXT 记录，请等待解析生效后重试') }
        if (!records.some(parts => parts.join('') === token)) throw new HttpError(400, 'DNS TXT 值与后台提供的验证值不一致')
        await transaction.execute(sql`select platform.confirm_tenant_domain(${value.host.toLowerCase()}, ${token})`)
        return { host: value.host.toLowerCase(), verified: true }
      } else throw new HttpError(404, '接口不存在')
      return { ok: true }
    })
    return Response.json({ ok: true, ...result })
  } catch (error) { return apiError(error) }
}
