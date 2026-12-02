import path from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { project, runtime, ports, tenants, platformEmail, sharedId, privateMediaId, jwt, connection, blobsContext } from './common.mjs'

export async function seed(credentials) {
  const database = connection(credentials)
  const accounts = {}
  try {
    for (const [email, password] of [...tenants.map(tenant => [tenant.email, credentials.tenantPasswords[tenant.theme]]), [platformEmail, credentials.platformPassword]]) {
      const existing = await database`select id from auth.users where email = ${email}`
      if (existing[0]) { accounts[email] = existing[0].id; continue }
      const response = await fetch(`http://127.0.0.1:${ports.gateway}/auth/v1/admin/users`, {
        method: 'POST', headers: { apikey: jwt(credentials, 'service_role'), Authorization: `Bearer ${jwt(credentials, 'service_role')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, email_confirm: true }), signal: AbortSignal.timeout(15000),
      })
      if (!response.ok) throw new Error(`Local Auth user creation failed (${response.status})`)
      accounts[email] = (await response.json()).id
    }
    await writeFile(path.join(runtime, 'accounts.json'), JSON.stringify(accounts, null, 2), { mode: 0o600 })
    process.env.NETLIFY_BLOBS_CONTEXT = blobsContext(credentials)
    for (const tenant of tenants) {
      const schema = `tenant_${tenant.id.replaceAll('-', '')}`
      if ((await database`select id from platform.tenants where id = ${tenant.id}`).length) continue
      const source = JSON.parse(await readFile(path.join(project, 'packages/core/seed', `${tenant.theme}.json`), 'utf8'))
      const assets = tenant.theme === 'canghan' ? JSON.parse(await readFile(path.join(project, 'packages/core/seed/canghan-media.json'), 'utf8')).assetFiles : []
      const store = getStore({ name: `tenant-${tenant.id}`, consistency: 'strong' })
      for (const asset of assets) {
        const bytes = await readFile(path.join(project, 'apps/storefront/server-assets/canghan', asset.filename))
        if (bytes.length !== asset.size || createHash('sha256').update(bytes).digest('hex') !== asset.sha256) throw new Error('Fixture image checksum mismatch')
        await store.set(`fixture/${asset.id}`, bytes, { metadata: { tenantId: tenant.id, sha256: asset.sha256 } })
      }
      await store.set('private/canary.pdf', `%PDF-1.4\n${tenant.theme} private local fixture\n%%EOF`, { metadata: { tenantId: tenant.id } })
      await database.begin(async transaction => {
        await transaction`select platform.provision_tenant(${tenant.id}::uuid, ${tenant.name}, ${tenant.theme})`
        await transaction`insert into platform.tenant_memberships(tenant_id,user_id) values(${tenant.id},${accounts[tenant.email]})`
        await transaction`insert into platform.tenant_domains(hostname,tenant_id,verified_at,verification_token) values(${tenant.host},${tenant.id},now(),'local-only-fixture')`
        await transaction`insert into ${transaction(schema)}.site_settings(id,data,home) values(1,${transaction.json(source.settings)},${transaction.json(source.home)})`
        for (const category of source.categories) await transaction`insert into ${transaction(schema)}.categories(id,parent_id,slug,sort,data) values(${category.id},${category.parentId},${category.slug},${category.sort},${transaction.json(category)})`
        for (const kind of ['products', 'articles', 'pages']) for (const entry of source[kind]) await transaction`insert into ${transaction(schema)}.${transaction(kind)}(id,slug,status,category_id,data) values(${entry.id},${entry.slug},${entry.status},${entry.categoryId},${transaction.json(entry)})`
        for (const asset of assets) await transaction`insert into ${transaction(schema)}.media_assets(id,blob_key,filename,mime_type,size,visibility) values(${asset.id},${'fixture/' + asset.id},${asset.filename},${asset.mimeType},${asset.size},'public')`
        const draft = { ...source.products[0], id: sharedId, slug: 'isolation-canary', status: 'draft', categoryId: null, cover: null, blocks: { en: [], zh: [] }, title: { en: `${tenant.theme} private draft`, zh: tenant.name }, publishedAt: null }
        await transaction`insert into ${transaction(schema)}.products(id,slug,status,data) values(${sharedId},'isolation-canary','draft',${transaction.json(draft)})`
        await transaction`insert into ${transaction(schema)}.pages(id,slug,status,data) values(${sharedId},'private-isolation-page','draft',${transaction.json(draft)})`
        await transaction`insert into ${transaction(schema)}.media_assets(id,blob_key,filename,mime_type,size,visibility) values(${privateMediaId},'private/canary.pdf','private.pdf','application/pdf',100,'private')`
        await transaction`insert into ${transaction(schema)}.inquiries(data) values(${transaction.json({ name: tenant.theme, message: 'Private local validation inquiry', netlifyStatus: 'pending' })})`
      })
    }
    await database`insert into platform.platform_admins(user_id) values(${accounts[platformEmail]}) on conflict do nothing`
    console.log('Real local Auth accounts, two customer schemas, image fixtures and platform membership ready; no aggregation consent granted.')
  } finally { await database.end() }
}
