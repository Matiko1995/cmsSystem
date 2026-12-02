import assert from 'node:assert/strict'
import path from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { randomUUID, createHash } from 'node:crypto'
import { load } from 'cheerio'
import { runtime, tenants, platformHost, platformEmail, sharedId, privateMediaId, connection, secrets, http, lockLifecycle } from './common.mjs'

lockLifecycle()
const credentials = await secrets()
const accounts = JSON.parse(await readFile(path.join(runtime, 'accounts.json'), 'utf8'))
const database = connection(credentials)
const web = connection(credentials, 'cms_web')
const sync = connection(credentials, 'cms_sync')
const checks = []
const started = new Date().toISOString()
const pass = name => { checks.push(name); console.log(`PASS ${name}`) }
const schema = tenant => 'tenant_' + tenant.id.replaceAll('-', '')
const cookieHeader = jar => Object.entries(jar).map(([name, value]) => `${name}=${value}`).join('; ')
async function call(host, pathname, { jar, method = 'GET', data, body, headers = {} } = {}) {
  const result = await http(host, pathname, {
    method, headers: { ...(jar ? { Cookie: cookieHeader(jar) } : {}), ...(method === 'GET' ? {} : { Origin: `http://${host}` }), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers },
    body: data === undefined ? body : JSON.stringify(data),
  })
  if (jar) for (const cookie of result.headers['set-cookie'] || []) {
    const pair = cookie.split(';')[0]
    const separator = pair.indexOf('=')
    if (separator >= 0) jar[pair.slice(0, separator)] = pair.slice(separator + 1)
  }
  try { result.data = JSON.parse(result.text) } catch {}
  return result
}
const status = (result, expected) => assert.equal(result.status, expected, result.data?.error || `HTTP ${result.status}`)
async function crawlSitemap(host, label) {
  const sitemap = await call(host, '/sitemap.xml')
  status(sitemap, 200)
  const locations = load(sitemap.text, { xml: true })('loc').map((_, node) => load(node).text()).get()
  assert.ok(locations.length > 0)
  assert.equal(new Set(locations).size, locations.length)
  const sitemapUrls = new Set(locations.map(location => new URL(location).href))
  for (const location of locations) {
    const url = new URL(location)
    assert.equal(url.origin, `http://${host}`)
    const response = await call(host, url.pathname, { headers: { 'User-Agent': 'bingbot' } })
    assert.equal(response.status, 200, `${label}: ${location} returned ${response.status}`)
    const html = load(response.text)
    assert.equal(new URL(html('link[rel=canonical]').attr('href')).href, new URL(location).href, location)
    assert.ok(!html('meta[name=robots]').attr('content')?.includes('noindex'), location)
    assert.ok(html('title').text().trim(), location)
    assert.equal(JSON.parse(html('script[type="application/ld+json"]').first().text())['@context'], 'https://schema.org', location)
    const alternateLinks = html('link[rel="alternate"][hreflang]').toArray()
    assert.ok(alternateLinks.length > 0, `${label}: missing hreflang for ${location}`)
    const alternateHrefs = alternateLinks.map(node => new URL(html(node).attr('href'), location).href)
    for (const alternate of alternateHrefs) assert.ok(sitemapUrls.has(alternate), `${label}: hreflang points outside sitemap: ${alternate}`)
    assert.ok(alternateLinks.some(node => html(node).attr('hreflang') === 'x-default'), `${label}: missing x-default for ${location}`)
  }
  pass(`${label}: all ${locations.length} sitemap URLs have HTTP 200, matching canonical and valid JSON-LD in bingbot HTML`)
}
async function login(host, email, password) {
  const jar = {}
  const result = await call(host, '/api/auth/login', { jar, method: 'POST', data: { email, password } })
  status(result, 200)
  assert.ok(Object.keys(jar).length)
  return jar
}
const sessions = []
let createdId
let createdArticleId
let uploadedId
let createdPageId
const createdCategories = []
try {
  assert.equal((await database`select purpose from validation_marker`)[0].purpose, 'native-cms-local-validation-v1')
  for (const email of [...tenants.map(tenant => tenant.email), platformEmail]) await database`delete from platform.rate_limits where key = ${'login:' + createHash('sha256').update(email).digest('hex')}`
  const roles = await web`select current_user as name, rolsuper, rolbypassrls from pg_roles where rolname = current_user`
  assert.deepEqual(roles[0], { name: 'cms_web', rolsuper: false, rolbypassrls: false })
  pass('independent database marker and restricted non-superuser/non-bypass runtime role')
  assert.equal((await database`select count(*)::integer as count from platform.tenants`)[0].count, 2)
  for (const tenant of tenants) {
    status(await call(tenant.host, '/admin/login'), 200)
    status(await call(tenant.host, '/api/cms/products'), 401)
    const jar = await login(tenant.host, tenant.email, credentials.tenantPasswords[tenant.theme])
    sessions.push({ host: tenant.host, jar })
    const admin = await call(tenant.host, '/api/cms/products', { jar })
    status(admin, 200)
    assert.equal(admin.data.products.find(product => product.id === sharedId).title.en, `${tenant.theme} private draft`)
    assert.ok(admin.data.inquiries.some(inquiry => inquiry.data.name === tenant.theme))
    status(await call(tenant.host, '/admin', { jar }), 200)
    const home = await call(tenant.host, tenant.theme === 'canghan' ? '/' : '/en')
    status(home, 200)
    pass(`${tenant.theme}: real password login, native admin, native homepage and own content work`)
  }
  const first = tenants[0]
  const second = tenants[1]
  const firstJar = sessions[0].jar
  const secondJar = sessions[1].jar
  const inquiryBefore = (await call(first.host, '/api/cms/products', { jar: firstJar })).data.inquiries[0]
  const inquiryUpdate = { id: inquiryBefore.id, status: 'contacted', note: '已联系客户，等待规格确认。' }
  try {
    status(await call(first.host, '/api/inquiries/manage', { method: 'POST', data: inquiryUpdate }), 401)
    status(await call(first.host, '/api/inquiries/manage', { jar: secondJar, method: 'POST', data: inquiryUpdate }), 403)
    status(await call(first.host, '/api/inquiries/manage', { jar: firstJar, method: 'POST', data: inquiryUpdate, headers: { Origin: `http://${second.host}` } }), 403)
    status(await call(first.host, '/api/inquiries/manage', { jar: firstJar, method: 'POST', data: { ...inquiryUpdate, status: 'invalid' } }), 400)
    status(await call(first.host, '/api/inquiries/manage', { jar: firstJar, method: 'POST', data: { ...inquiryUpdate, note: 'x'.repeat(5001) } }), 400)
    status(await call(first.host, '/api/inquiries/manage', { jar: firstJar, method: 'POST', data: { ...inquiryUpdate, id: randomUUID() } }), 404)
    status(await call(first.host, '/api/inquiries/manage', { jar: firstJar, method: 'POST', data: inquiryUpdate }), 200)
    const inquiryAfter = (await call(first.host, '/api/cms/products', { jar: firstJar })).data.inquiries.find(item => item.id === inquiryBefore.id)
    assert.equal(inquiryAfter.data.workflowStatus, 'contacted')
    assert.equal(inquiryAfter.data.internalNote, inquiryUpdate.note)
    assert.equal(inquiryAfter.data.email, inquiryBefore.data.email)
    assert.ok(inquiryAfter.data.handledBy && inquiryAfter.data.handledAt)
    pass('inquiry workflow persists status and private notes; anonymous, foreign-member, CSRF, invalid and missing-record writes rejected')
  } finally {
    await database`update ${database(schema(first))}.inquiries set data=${database.json(inquiryBefore.data)} where id=${inquiryBefore.id}::uuid`
  }
  for (const [host, jar] of [[second.host, firstJar], [first.host, secondJar]]) {
    status(await call(host, '/api/cms/products', { jar }), 403)
    status(await call(host, '/api/cms/products', { jar, method: 'POST', data: {} }), 403)
    status(await call(host, '/api/cms/products', { jar, method: 'DELETE', data: { id: sharedId } }), 403)
    status(await call(host, '/api/media', { jar, method: 'POST', body: Buffer.from('forged file') }), 403)
  }
  pass('both directions: stolen/forwarded customer cookies cannot read, save, delete or upload for the other tenant')
  status(await call('unknown.localhost:3410', '/api/cms/products', { jar: firstJar }), 404)
  const forged = await call(first.host, '/api/cms/products?tenantId=' + second.id, { jar: firstJar, headers: { 'X-Tenant-Id': second.id, 'X-Forwarded-Host': second.host } })
  status(forged, 200)
  assert.equal(forged.data.products.find(product => product.id === sharedId).title.en, `${first.theme} private draft`)
  status(await call(first.host, '/api/cms/products', { jar: firstJar, method: 'POST', data: {}, headers: { Origin: `http://${second.host}` } }), 403)
  pass('unknown hosts rejected; query/header tenant spoofing ignored; cross-origin writes rejected')

  for (const [tenant, jar] of [[first, firstJar], [second, secondJar]]) {
    status(await call(tenant.host, `/api/media/${privateMediaId}`), 404)
    const own = await call(tenant.host, `/api/media/${privateMediaId}`, { jar })
    status(own, 200)
    assert.ok(own.text.includes(tenant.theme))
    assert.ok(own.headers['cache-control'].includes('no-store'))
    const otherJar = tenant === first ? secondJar : firstJar
    status(await call(tenant.host, `/api/media/${privateMediaId}`, { jar: otherJar }), 404)
  }
  pass('same private attachment ID/blob key in both tenants resolves only to the current tenant; no public or cross-tenant access')
  const secondData = (await call(second.host, '/api/cms/products', { jar: secondJar })).data
  const secondPublicMedia = secondData.media.find(asset => asset.visibility === 'public')
  status(await call(second.host, `/api/media/${secondPublicMedia.id}`), 200)
  status(await call(first.host, `/api/media/${secondPublicMedia.id}`), 404)
  pass('migrated Canghan images load via Blobs SDK and are not resolvable under Zhongchen host')

  const platformJar = await login(platformHost, platformEmail, credentials.platformPassword)
  sessions.push({ host: platformHost, jar: platformJar })
  status(await call(platformHost, '/admin', { jar: platformJar }), 200)
  status(await call(platformHost, '/api/platform/moderation', { jar: firstJar, method: 'POST', data: { term: 'not-allowed', active: true } }), 403)
  status(await call(first.host, '/api/cms/products', { jar: platformJar }), 403)
  status(await call(second.host, '/api/cms/products', { jar: platformJar }), 403)
  status(await call(platformHost, '/api/platform/moderation', { jar: platformJar, method: 'POST', data: { term: 'local-validation-only', active: false } }), 200)
  pass('platform and customer memberships are separate; platform login does not grant private CMS access')
  assert.equal((await database`select count(*)::integer as count from platform.consent_agreements`)[0].count, 0)
  assert.equal((await database`select count(*)::integer as count from platform.catalog_products`)[0].count, 0)
  const published = secondData.products.find(product => product.status === 'published')
  assert.deepEqual((await sync`select platform.export_product(${second.id}::uuid,${published.id}::uuid,null) as data`)[0].data, { status: 'withdrawn' })
  await assert.rejects(sync`select * from ${sync(schema(second))}.products`, error => error.code === '42501')
  pass('no consent is fabricated; restricted sync cannot read schemas or export unsigned products')

  await web.begin(async transaction => {
    await transaction`select set_config('app.tenant_id',${first.id},true),set_config('app.user_id',${accounts[first.email]},true)`
    for (const relation of ['products', 'pages', 'site_settings', 'categories', 'media_assets', 'inquiries']) {
      assert.ok((await transaction`select * from ${transaction(schema(first))}.${transaction(relation)}`).length > 0)
      assert.equal((await transaction`select * from ${transaction(schema(second))}.${transaction(relation)}`).length, 0)
    }
    assert.equal((await transaction`update ${transaction(schema(second))}.products set status = 'draft' returning id`).length, 0)
    assert.equal((await transaction`select * from platform.tenants`).length, 0)
  })
  await assert.rejects(web`delete from ${web(schema(second))}.products`, error => error.code === '42501')
  await assert.rejects(web.begin(async transaction => {
    await transaction`select set_config('app.tenant_id',${first.id},true),set_config('app.user_id',${accounts[first.email]},true)`
    await transaction`insert into ${transaction(schema(second))}.products(slug,status,data) values('forged-isolation','draft','{}')`
  }), error => error.code === '42501')
  pass('database RLS isolates six data types and denies cross-schema insert/update/delete')
  assert.equal((await web`select platform.is_member(${first.id}::uuid) as allowed`)[0].allowed, false)
  await assert.rejects(web`update platform.audit_log set outcome = 'forged'`, error => error.code === '42501')
  await assert.rejects(web`delete from platform.audit_log`, error => error.code === '42501')
  await assert.rejects(web`select * from auth.users`, error => error.code === '42501')
  pass('pooled request identity resets; runtime cannot alter audit records or read Auth credential tables')
  await database`update platform.tenant_memberships set active=false where tenant_id=${first.id} and user_id=${accounts[first.email]}`
  try { status(await call(first.host, '/api/cms/products', { jar: firstJar }), 403) }
  finally { await database`update platform.tenant_memberships set active=true where tenant_id=${first.id} and user_id=${accounts[first.email]}` }
  await database`update platform.tenants set active=false where id=${first.id}`
  try { status(await call(first.host, '/api/cms/products', { jar: firstJar }), 404) }
  finally { await database`update platform.tenants set active=true where id=${first.id}` }
  pass('revoked membership and disabled tenant block existing authenticated sessions immediately')

  const beforeOther = await database`select id,revision,status,data from ${database(schema(second))}.products order by id`
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=', 'base64')
  const upload = await call(first.host, '/api/media', { jar: firstJar, method: 'POST', body: png, headers: { 'Content-Type': 'image/png', 'X-File-Name': 'validation-cover.png', 'X-Visibility': 'public' } })
  status(upload, 200)
  uploadedId = upload.data.id
  assert.deepEqual((await call(first.host, `/api/media/${uploadedId}`)).bytes, png)
  status(await call(second.host, `/api/media/${uploadedId}`), 404)
  pass('native upload writes through Netlify Blobs SDK; retrieved bytes match and foreign host cannot access')
  const suffix = randomUUID().slice(0, 8)
  const rootCategory = { id: randomUUID(), parentId: null, slug: `validation-category-${suffix}`, name: { en: `Validation Category ${suffix}`, zh: '栏目验收' }, description: { en: 'Category description', zh: '栏目描述' }, kind: 'list', sort: 20, showInNav: true }
  const childCategory = { ...rootCategory, id: randomUUID(), parentId: rootCategory.id, slug: `validation-child-${suffix}` }
  for (const category of [rootCategory, childCategory]) {
    status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'POST', data: category }), 200)
    createdCategories.push(category.id)
  }
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'POST', data: { ...rootCategory, parentId: childCategory.id } }), 400)
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'POST', data: { ...rootCategory, parentId: randomUUID() } }), 400)
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'POST', data: { ...rootCategory, id: randomUUID() } }), 409)
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'DELETE', data: { id: rootCategory.id } }), 409)
  const changedCategory = { ...childCategory, name: { en: 'Updated category', zh: '已修改栏目' } }
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'POST', data: changedCategory }), 200)
  const categoryData = (await call(first.host, '/api/cms/products', { jar: firstJar })).data
  assert.equal(categoryData.categories.find(item => item.id === childCategory.id).name.en, 'Updated category')
  const categoryPage = await call(first.host, `/en/category/${childCategory.slug}`)
  status(categoryPage, 200)
  assert.ok(load(categoryPage.text)('title').text().includes('Updated category'))
  pass('category create/read/update persist, public category renders its title, cycles, invalid parents, duplicate slugs and deleting parents are rejected')
  const draft = {
    slug: `validation-product-${suffix}`, title: { en: `Validation Product ${suffix}`, zh: `隔离验证产品 ${suffix}` },
    summary: { en: 'Local-only validation content', zh: '仅本地验收' }, body: { en: '<p>Safe product content</p><script>alert(1)</script>', zh: '<p>本地测试正文</p>' },
    status: 'draft', categoryId: null, cover: uploadedId, specifications: [],
    variants: [
      { id: randomUUID(), modelNumber: `M6-${suffix}`, label: { en: 'M6 model', zh: 'M6 型号' }, image: uploadedId, specifications: [{ label: { en: 'Length', zh: '长度' }, value: { en: '20 mm', zh: '20 毫米' } }] },
      { id: randomUUID(), modelNumber: `M8-${suffix}`, label: { en: 'M8 model', zh: 'M8 型号' }, image: uploadedId, specifications: [] },
    ],
    seo: { en: { title: `Validation SEO ${suffix}`, description: 'Local validation', keywords: 'local' }, zh: { title: '本地验证', description: '本地验证', keywords: '本地' } }, publishedAt: null,
  }
  const pageInput = { ...draft, slug: `validation-page-${suffix}`, categoryId: childCategory.id, cover: null, variants: [], body: { en: '<p>Server rendered CMS page content</p>', zh: '<p>服务端渲染单页内容</p>' } }
  const savedPage = await call(first.host, '/api/cms/pages', { jar: firstJar, method: 'POST', data: pageInput })
  status(savedPage, 200)
  createdPageId = savedPage.data.id
  status(await call(first.host, `/en/${pageInput.slug}`), 404)
  status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'DELETE', data: { id: childCategory.id } }), 409)
  const publishedPage = await call(first.host, '/api/cms/pages', { jar: firstJar, method: 'POST', data: { ...savedPage.data, title: { en: 'Updated single page', zh: '已修改单页' }, status: 'published', publishedAt: new Date().toISOString() } })
  status(publishedPage, 200)
  const pageHtml = await call(first.host, `/en/${pageInput.slug}`)
  status(pageHtml, 200)
  const pageDocument = load(pageHtml.text)
  assert.equal(pageDocument('h1').text(), 'Updated single page')
  assert.ok(pageDocument('.zc-prose').text().includes('Server rendered CMS page content'))
  assert.equal(pageDocument('link[rel=canonical]').attr('href'), `http://${first.host}/en/${pageInput.slug}`)
  assert.equal(pageDocument('meta[name=description]').attr('content'), pageInput.seo.en.description)
  const pageJsonLd = JSON.parse(pageDocument('script[type="application/ld+json"]').first().text())
  assert.equal(pageJsonLd['@type'], 'WebPage')
  assert.equal(pageJsonLd.name, 'Updated single page')
  try {
    status(await call(first.host, '/api/cms/template', { jar: firstJar, method: 'POST', data: { template: 'not-a-template' } }), 400)
    status(await call(first.host, '/api/cms/template', { jar: firstJar, method: 'POST', data: { template: 'enterprise-standard' } }), 200)
    const initialHome = (await call(first.host, '/api/cms/products', { jar: firstJar })).data.home
    const configuredHome = structuredClone(initialHome)
    configuredHome.en.blocks = configuredHome.en.blocks.filter(block => block.id !== 'enterprise-home-copy')
    configuredHome.zh.blocks = configuredHome.zh.blocks.filter(block => block.id !== 'enterprise-home-copy')
    const addCopy = (data, locale, key, value) => {
      let block = data[locale].blocks.find(item => item.id === 'enterprise-home-copy')
      if (!block) { block = { id: 'enterprise-home-copy', type: 'editorial', tree: { tag: 'div', attrs: { 'data-enterprise-copy': 'true' }, children: [] } }; data[locale].blocks.push(block) }
      block.tree.children.push({ tag: 'p', attrs: { 'data-copy-key': key }, children: [value] })
    }
    addCopy(configuredHome, 'en', 'homeTitle', `Editor-managed title ${suffix}`)
    addCopy(configuredHome, 'zh', 'homeTitle', `后台装修首页标题 ${suffix}`)
    status(await call(first.host, '/api/cms/home', { jar: firstJar, method: 'POST', data: configuredHome }), 200)
    let enterpriseHome = await call(first.host, '/en')
    status(enterpriseHome, 200)
    assert.ok(enterpriseHome.text.includes(`Editor-managed title ${suffix}`))
    enterpriseHome = await call(first.host, '/zh')
    status(enterpriseHome, 200)
    assert.ok(enterpriseHome.text.includes(`后台装修首页标题 ${suffix}`))
    const switched = await call(first.host, '/api/cms/pages', { jar: firstJar })
    assert.equal(switched.data.template, 'enterprise-standard')
    assert.ok(switched.data.pages.some(item => item.id === createdPageId))
    const enterprisePage = await call(first.host, `/en/${pageInput.slug}`)
    status(enterprisePage, 200)
    const enterpriseHtml = load(enterprisePage.text)
    assert.ok(enterpriseHtml('h1').text().includes('Updated single page'))
    assert.ok(enterpriseHtml('title').text().includes(pageInput.seo.en.title))
    assert.ok(enterpriseHtml('body').text().includes('Server rendered CMS page content'))
    assert.equal(enterpriseHtml('link[rel=canonical]').attr('href'), `http://${first.host}/en/${pageInput.slug}`)
    await crawlSitemap(first.host, 'enterprise-standard')
    pass('template selection persists, rejects unknown templates and renders existing CMS content and SEO without data loss')
  } finally {
    const latestHome = (await call(first.host, '/api/cms/products', { jar: firstJar })).data.home
    latestHome.en.blocks = latestHome.en.blocks.filter(block => block.id !== 'enterprise-home-copy')
    latestHome.zh.blocks = latestHome.zh.blocks.filter(block => block.id !== 'enterprise-home-copy')
    status(await call(first.host, '/api/cms/home', { jar: firstJar, method: 'POST', data: latestHome }), 200)
    status(await call(first.host, '/api/cms/template', { jar: firstJar, method: 'POST', data: { template: 'zhongchen-industrial' } }), 200)
  }
  const mapPublished = await call(first.host, '/sitemap.xml')
  status(mapPublished, 200)
  assert.ok(load(mapPublished.text, { xml: true })('loc').toArray().some(node => load(node).text() === `http://${first.host}/en/${pageInput.slug}`))
  const withdrawnPage = await call(first.host, '/api/cms/pages', { jar: firstJar, method: 'POST', data: { ...publishedPage.data, status: 'draft' } })
  status(withdrawnPage, 200)
  status(await call(first.host, `/en/${pageInput.slug}`), 404)
  assert.ok(!(await call(first.host, '/sitemap.xml')).text.includes(pageInput.slug))
  status(await call(first.host, '/api/cms/pages', { jar: firstJar, method: 'DELETE', data: { id: createdPageId } }), 200)
  assert.ok(!(await call(first.host, '/api/cms/pages', { jar: firstJar })).data.pages.some(item => item.id === createdPageId))
  for (const id of [childCategory.id, rootCategory.id]) status(await call(first.host, '/api/cms/categories', { jar: firstJar, method: 'DELETE', data: { id } }), 200)
  assert.ok(!(await call(first.host, '/api/cms/categories', { jar: firstJar })).data.categories.some(item => createdCategories.includes(item.id)))
  pass('single-page CRUD, category reference protection, server-rendered body, canonical, metadata, JSON-LD and publish/withdraw sitemap lifecycle pass')
  const robots = await call(first.host, '/robots.txt')
  status(robots, 200)
  assert.ok(robots.text.includes('Disallow: /admin'))
  assert.ok(robots.text.includes(`Sitemap: http://${first.host}/sitemap.xml`))
  const sitemap = await call(first.host, '/sitemap.xml')
  status(sitemap, 200)
  const locations = load(sitemap.text, { xml: true })('loc').map((_, node) => load(node).text()).get()
  assert.ok(locations.length > 0)
  assert.equal(new Set(locations).size, locations.length)
  for (const location of locations) {
    const url = new URL(location)
    assert.equal(url.origin, `http://${first.host}`)
    const response = await call(first.host, url.pathname, { headers: { 'User-Agent': 'Googlebot' } })
    status(response, 200)
    const html = load(response.text)
    assert.equal(html('link[rel=canonical]').attr('href'), location)
    assert.ok(!html('meta[name=robots]').attr('content')?.includes('noindex'))
    assert.ok(html('title').text().trim())
    const structured = html('script[type="application/ld+json"]').first().text()
    assert.equal(JSON.parse(structured)['@context'], 'https://schema.org')
  }
  pass(`robots and all ${locations.length} sitemap URLs return crawlable server HTML with matching canonical, title and valid schema context`)
  await crawlSitemap(second.host, 'canghan')
  const saved = await call(first.host, '/api/cms/products', { jar: firstJar, method: 'POST', data: draft })
  status(saved, 200)
  createdId = saved.data.id
  assert.equal(saved.data.status, 'draft')
  assert.equal(saved.data.revision, 1)
  assert.ok(!saved.data.body.en.includes('<script'))
  status(await call(first.host, `/en/products/${draft.slug}`), 404)
  status(await call(first.host, `/api/media/${uploadedId}`, { jar: firstJar, method: 'DELETE' }), 409)
  pass('create real draft with uploaded cover; sanitize rich text; hide draft publicly; protect referenced media')
  const edit = { ...saved.data, title: { en: `Updated Validation Product ${suffix}`, zh: `已编辑验证产品 ${suffix}` } }
  const updated = await call(first.host, '/api/cms/products', { jar: firstJar, method: 'POST', data: edit })
  status(updated, 200)
  const reread = await call(first.host, '/api/cms/products', { jar: firstJar })
  assert.equal(reread.data.products.find(product => product.id === createdId).title.en, edit.title.en)
  assert.equal(updated.data.revision, 2)
  pass('native edit persists in PostgreSQL and appears on authenticated reload')
  const publish = await call(first.host, '/api/cms/products', { jar: firstJar, method: 'POST', data: { ...updated.data, status: 'published', publishedAt: new Date().toISOString() } })
  status(publish, 200)
  const publicPage = await call(first.host, `/en/products/${draft.slug}`)
  status(publicPage, 200)
  assert.ok(publicPage.text.includes(edit.title.en))
  assert.ok(publicPage.text.includes(draft.seo.en.title))
  assert.ok(publicPage.text.includes(`M6-${suffix}`) && publicPage.text.includes(`M8-${suffix}`))
  assert.equal((publicPage.text.match(new RegExp(`/api/media/${uploadedId}`, 'g')) || []).length >= 2, true)
  status(await call(second.host, `/products/${draft.slug}`), 404)
  assert.deepEqual(await database`select id,revision,status,data from ${database(schema(second))}.products order by id`, beforeOther)
  const events = await database`select revision from ${database(schema(first))}.product_outbox where product_id = ${createdId} order by revision`
  assert.deepEqual(events.map(event => Number(event.revision)), [1, 2, 3])
  pass('publish appears on the correct public site with SEO and two models sharing one image; foreign site unchanged; durable outbox records all revisions')
  assert.equal((await database`select count(*)::integer as count from platform.catalog_products`)[0].count, 0)
  const unpublish = await call(first.host, '/api/cms/products', { jar: firstJar, method: 'POST', data: { ...publish.data, status: 'draft', cover: null } })
  status(unpublish, 200)
  status(await call(first.host, `/en/products/${draft.slug}`), 404)
  status(await call(first.host, '/api/cms/products', { jar: firstJar, method: 'DELETE', data: { id: createdId } }), 200)
  const deleted = (await database`select deleted_at,status,revision from ${database(schema(first))}.products where id=${createdId}`)[0]
  assert.ok(deleted.deleted_at)
  assert.equal(deleted.status, 'draft')
  assert.equal(Number(deleted.revision), 5)
  assert.ok((await database`select id from platform.audit_log where tenant_id=${first.id} and product_id=${createdId} and operation='withdraw'`).length > 0)
  const articleInput = { ...draft, slug: `validation-article-${suffix}`, cover: null, variants: [], body: { en: `<p style="text-align:center"><u>Article formatting</u><span style="font-size:24px;color:#087f78">Editor</span></p><table><tbody><tr><td>Table content</td></tr></tbody></table><img src="/api/media/${uploadedId}" alt="Diagram" onerror="alert(1)">`, zh: '<p>正文编辑器验证</p>' } }
  const article = await call(first.host, '/api/cms/articles', { jar: firstJar, method: 'POST', data: articleInput })
  status(article, 200)
  createdArticleId = article.data.id
  assert.ok(article.data.body.en.includes('text-align:center'))
  assert.ok(article.data.body.en.includes('font-size:24px'))
  assert.ok(article.data.body.en.includes('<table>'))
  assert.ok(article.data.body.en.includes(`<img src="/api/media/${uploadedId}"`))
  assert.ok(!article.data.body.en.includes('onerror'))
  status(await call(second.host, '/api/cms/articles', { jar: secondJar, method: 'POST', data: articleInput }), 400)
  status(await call(first.host, `/api/media/${uploadedId}`, { jar: firstJar, method: 'DELETE' }), 409)
  const publishedArticle = await call(first.host, '/api/cms/articles', { jar: firstJar, method: 'POST', data: { ...article.data, status: 'published', publishedAt: new Date().toISOString() } })
  status(publishedArticle, 200)
  const articlePage = await call(first.host, `/en/articles/${articleInput.slug}`)
  status(articlePage, 200)
  assert.ok(articlePage.text.includes('Article formatting'))
  assert.ok(articlePage.text.includes(`/api/media/${uploadedId}`))
  status(await call(second.host, `/articles/${articleInput.slug}`), 404)
  status(await call(first.host, '/api/cms/articles', { jar: firstJar, method: 'DELETE', data: { id: createdArticleId } }), 200)
  pass('article document formatting and tenant-local inline images persist; cross-tenant references and deleting in-use images are rejected')
  status(await call(first.host, `/api/media/${uploadedId}`, { jar: firstJar, method: 'DELETE' }), 200)
  uploadedId = null
  pass('unpublish and soft-delete remove public visibility, record withdrawal audit, and release the cover image')
  const cookieBeforeLogout = { ...firstJar }
  status(await call(first.host, '/api/auth/logout', { jar: firstJar, method: 'POST', data: {} }), 200)
  status(await call(first.host, '/api/cms/products', { jar: firstJar }), 401)
  status(await call(first.host, '/api/cms/products', { jar: cookieBeforeLogout }), 401)
  pass('logout clears browser session and invalidates replayed old session cookies')
  await writeFile(path.join(runtime, 'verification.json'), JSON.stringify({ started, finished: new Date().toISOString(), passed: checks.length, checks, workflowProductId: createdId, boundary: 'real local Supabase Auth + PostgreSQL + original Next apps + official local Blobs emulator; no cloud/DNS/Forms/Image CDN acceptance' }, null, 2), { mode: 0o600 })
  console.log(`\n${checks.length} verification groups passed. Evidence: validation/runtime/verification.json`)
} finally {
  if (createdPageId) await call(tenants[0].host, '/api/cms/pages', { jar: sessions[0]?.jar, method: 'DELETE', data: { id: createdPageId } }).catch(() => {})
  if (createdPageId) await database`update ${database(schema(tenants[0]))}.pages set category_id=null where id=${createdPageId}::uuid and deleted_at is not null`.catch(() => {})
  for (const id of [...createdCategories].reverse()) await database`delete from ${database(schema(tenants[0]))}.categories where id=${id}::uuid`.catch(() => {})
  if (createdArticleId) await call(tenants[0].host, '/api/cms/articles', { jar: sessions[0]?.jar, method: 'DELETE', data: { id: createdArticleId } }).catch(() => {})
  if (createdId) await call(tenants[0].host, '/api/cms/products', { jar: sessions[0]?.jar, method: 'DELETE', data: { id: createdId } }).catch(() => {})
  if (uploadedId) await call(tenants[0].host, `/api/media/${uploadedId}`, { jar: sessions[0]?.jar, method: 'DELETE' }).catch(() => {})
  await Promise.allSettled(sessions.map(session => call(session.host, '/api/auth/logout', { jar: session.jar, method: 'POST', data: {} })))
  await Promise.all([database.end(), web.end(), sync.end()])
}
