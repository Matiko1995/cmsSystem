import assert from 'node:assert/strict'
import { load } from 'cheerio'
import { compilePackage } from '../packages/template-kit/compiler'
import { locales } from '../packages/template-kit/contracts'
import { previewOrigin } from '../packages/template-kit/seo'
import path from 'node:path'
import { request } from 'node:http'

const bundle = await compilePackage(path.resolve(import.meta.dirname, '../templates/enterprise-standard'))
const pages = new Set<string>()
for (const locale of locales) for (const route of bundle.routes.routes) {
  const routes = route.model && route.path.includes(':slug') ? bundle.mock[locale][route.model].map(entry => route.path.replace(':slug', entry.slug)) : [route.path]
  for (const route of routes) pages.add(`/${locale}${route === '/' ? '' : route}`)
}
pages.add('/zh/products?page=2')
pages.add('/en/products?category=sheet')
pages.add('/zh/products?q=nothing-matches-this')
const checkedAssets = new Set<string>()
for (const pathname of pages) {
  const response = await fetch(`${previewOrigin}${pathname}`)
  assert.equal(response.status, 200, pathname)
  assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/)
  const document = load(await response.text())
  assert.equal(document('main').length, 1, `${pathname}: main`)
  assert.equal(document('h1').length, 1, `${pathname}: h1`)
  assert.equal(document('head title').length, 1, `${pathname}: title`)
  assert.ok(document('meta[name="description"]').attr('content'), `${pathname}: description`)
  assert.equal(document('link[rel="canonical"]').attr('href'), `${previewOrigin}${pathname}`, `${pathname}: canonical`)
  assert.match(document('meta[name="robots"]').attr('content') ?? '', /noindex/)
  assert.equal(document('html').attr('lang'), pathname.startsWith('/zh') ? 'zh' : 'en')
  const linkedData = JSON.parse(document('script[type="application/ld+json"]').text())
  assert.ok(linkedData['@graph'].length >= 3)
  assert.equal(document('meta[property="og:image"]').attr('content'), `${previewOrigin}/template-assets/images/share-card.png`)
  assert.equal(document('[data-cms-include], [data-cms-text], [data-cms-component]').length, 0, `${pathname}: uncompiled bindings`)
  for (const image of document('img').toArray()) {
    const source = document(image).attr('src')!
    assert.ok(document(image).attr('alt'), `${pathname}: image alt`)
    if (!checkedAssets.has(source)) { assert.equal((await fetch(`${previewOrigin}${source}`)).status, 200, source); checkedAssets.add(source) }
  }
  for (const anchor of document('a[href]').toArray()) {
    const href = document(anchor).attr('href')!
    if (href.startsWith('#')) { assert.equal(document(`[id="${href.slice(1)}"]`).length, 1, `${pathname}: ${href}`); continue }
    const url = new URL(href, previewOrigin)
    assert.equal(url.origin, previewOrigin)
    assert.ok(pages.has(url.pathname) || url.pathname === '/zh/products' || url.pathname === '/en/products', `${pathname}: broken link ${href}`)
  }
  console.log(`OK ${pathname}`)
}
for (const pathname of ['/zh/not-a-page', '/zh/products/missing', '/zh/products?page=0', '/zh/products?page=99', '/zh/products?category=other-tenant', '/api', '/admin', '/fr', '/sitemap.xml']) {
  assert.equal((await fetch(`${previewOrigin}${pathname}`)).status, 404, pathname)
}
const rejectedHostStatus = await new Promise<number | undefined>((resolve, reject) => {
  const probe = request(`${previewOrigin}/zh`, { headers: { Host: 'unbound.example:3430' } }, response => { response.resume(); resolve(response.statusCode) })
  probe.on('error', reject)
  probe.end()
})
assert.equal(rejectedHostStatus, 404)
assert.match(await (await fetch(`${previewOrigin}/robots.txt`)).text(), /Disallow: \//)
assert.equal((await fetch(`${previewOrigin}/template-assets/images/share-card.png`)).status, 200)
const formPage = load(await (await fetch(`${previewOrigin}/zh/contact`)).text())
assert.equal(formPage('form fieldset[disabled]').length, 1)
assert.equal(formPage('form[data-netlify], form[name="contact"]').length, 0)
console.log(`PASS: ${pages.size} rendered routes, 9 error cases, host isolation, image assets, robots, SEO and non-submitting preview form.`)
