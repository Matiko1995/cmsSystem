import assert from 'node:assert/strict'
import { load } from 'cheerio'
import { http, tenants } from './common.mjs'

let verified = 0
for (const locale of ['en', 'zh']) {
  const homepage = await http(tenants[0].host, `/${locale}`)
  assert.equal(homepage.status, 200)
  const home = load(homepage.text)
  const product = home(`a[href^="/${locale}/products/"]`).first().attr('href')
  const article = home(`a[href^="/${locale}/articles/"]`).first().attr('href')
  assert.ok(product)
  assert.ok(article)
  const routes = [
    [`/${locale}`, 'home'], [`/${locale}/products`, 'productList'], [product, 'productDetail'],
    [`/${locale}/articles`, 'newsList'], [article, 'newsDetail'], [`/${locale}/about`, 'pageDetail'],
    [`/${locale}/contact`, 'contact'], ...['applications', 'capability', 'material', 'process', 'quote'].map(section => [`/${locale}/${section}`, 'homeBlock']),
  ]
  for (const [pathname, page] of routes) {
    const response = await http(tenants[0].host, pathname)
    assert.equal(response.status, 200, pathname)
    const document = load(response.text)
    assert.equal(document(`[data-template-id="zhongchen-industrial"][data-template-page="${page}"]`).length, 1, pathname)
    assert.equal(document('header.zc-topbar').length, 1, pathname)
    assert.equal(document('footer.zc-foot').length, 1, pathname)
    assert.equal(document('main').length, 1, pathname)
    assert.equal(document('main#main-content').length, 1, pathname)
    assert.equal(document('#zc-hero').length, page === 'home' ? 1 : 0, pathname)
    assert.equal(document('[data-cms-slot], [data-cms-include]').length, 0, pathname)
    assert.ok(document('link[rel="canonical"]').attr('href')?.endsWith(pathname), pathname)
    assert.ok(document('script[type="application/ld+json"]').length, pathname)
    for (const element of document('.zc-nav a').toArray()) assert.ok(!document(element).attr('href')?.includes('#'), pathname)
    verified++
  }
  const missing = await http(tenants[0].host, `/${locale}/missing-composition-verification-page`)
  assert.equal(missing.status, 404)
  assert.match(load(missing.text)('meta[name="robots"]').attr('content') || '', /noindex/)
}
const canghan = await http(tenants[1].host, '/')
assert.equal(canghan.status, 200)
const other = load(canghan.text)
assert.equal(other('[data-template-id="zhongchen-industrial"], .zc-topbar, #zc-hero').length, 0)
assert.match(other('title').text(), /CANGHAN/i)
console.log(`${verified} Zhongchen pages passed shared-fragment, banner, SEO and route checks; 2 missing routes return 404/noindex; Canghan remains on its own theme.`)
