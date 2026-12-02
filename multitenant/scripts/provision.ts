import { randomBytes } from 'node:crypto'
import { resolveTxt } from 'node:dns/promises'
import postgres from 'postgres'
import { z } from 'zod'
import { themes, themeConfig } from '../packages/core/themes'
import { loadTenantSeed, seedTenant } from './tenant-seed'

const args = process.argv.slice(2)
const option = (name: string) => { const position = args.indexOf(name); return position < 0 ? undefined : args[position + 1] }
const command = !args[0] || args[0].startsWith('--') ? 'create' : args[0]
if (!['create', 'verify-domain', 'add-domain', 'platform-admin'].includes(command)) throw new Error('Unknown provisioning command')
const theme = option('--theme') || 'zhongchen'
const bundle = command === 'create' ? await loadTenantSeed(theme) : null
if (args.includes('--dry-run')) {
  if (!bundle) throw new Error('--dry-run is supported only for create')
  console.log(JSON.stringify({ dryRun: true, theme, products: bundle.seed.products.length, articles: bundle.seed.articles.length, pages: bundle.seed.pages.length, categories: bundle.seed.categories.length, images: bundle.assets.length, imageBytes: bundle.assets.reduce((total, asset) => total + asset.size, 0), requiredEnvironment: ['MIGRATION_DATABASE_URL', ...(bundle.assets.length ? ['MIGRATION_NETLIFY_SITE_ID', 'MIGRATION_NETLIFY_TOKEN'] : [])], cloudWrites: false, grantsAggregationConsent: false }, null, 2))
  process.exit(0)
}
const hostname = () => z.string().max(253).regex(/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/).parse(option('--host')?.toLowerCase())
const url = process.env.MIGRATION_DATABASE_URL
if (!url) throw new Error('MIGRATION_DATABASE_URL is required')
const connection = postgres(url, { max: 1, prepare: false })
try {
  if (command === 'verify-domain') {
    const host = hostname()
    const domains = await connection`select verification_token from platform.tenant_domains where hostname = ${host}`
    if (!domains[0]) throw new Error('Domain has not been registered')
    const records = await resolveTxt(`_cms-verify.${host}`)
    if (!records.some(record => record.join('') === domains[0].verification_token)) throw new Error('DNS TXT verification failed')
    await connection`update platform.tenant_domains set verified_at = now() where hostname = ${host}`
    console.log(`Verified ${host}; also bind this domain to the storefront deployment and enable TLS.`)
  } else if (command === 'platform-admin') {
    const user = z.uuid().parse(option('--user'))
    await connection`insert into platform.platform_admins(user_id) values(${user}::uuid) on conflict do nothing`
    console.log('Platform membership added to the existing Supabase Auth user.')
  } else {
    const id = z.uuid().parse(option('--id'))
    if (Object.values(themes).some(config => config.previewId === id)) throw new Error('Do not use preview IDs for live tenants')
    const host = hostname()
    const name = option('--name') || themeConfig(theme).name
    const token = `cms-${randomBytes(24).toString('hex')}`
    if (command === 'add-domain') await connection`insert into platform.tenant_domains(hostname, tenant_id, verification_token) values (${host}, ${id}::uuid, ${token})`
    else await seedTenant(connection, bundle!, { id, member: z.uuid().parse(option('--user')), host, name, token, confirmSite: option('--confirm-site') })
    console.log(`${command === 'add-domain' ? 'Registered additional domain' : `Created ${name}`}. Add TXT record _cms-verify.${host} with value ${token}, then run tenant:provision -- verify-domain --host ${host}. No aggregation consent has been granted.`)
  }
} finally { await connection.end() }
