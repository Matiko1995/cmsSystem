import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { compileHtml, compilePackage, validLocalUrl } from '../packages/template-kit/compiler'
import { locales, pageIds } from '../packages/template-kit/contracts'
import { binding, entryUrl, listUrl, resolvePage } from '../packages/template-kit/model'
import { pageMetadata, previewOrigin, serializeJsonLd, structuredData } from '../packages/template-kit/seo'

const directory = path.resolve(import.meta.dirname, '../templates/enterprise-standard')
const bundle = await compilePackage(directory)

test('category route canonical does not repeat its own category filter', () => {
  const context = resolvePage(bundle, 'en', ['products'])!
  const category = 'fasteners'
  const route = { ...context, pathname: `/en/category/${category}`, category }
  assert.equal(listUrl(route), `/en/category/${category}`)
  assert.equal(listUrl(route, { page: 2 }), `/en/category/${category}?page=2`)
  assert.equal(listUrl(route, { category: 'other' }), `/en/category/${category}?category=other`)
})

test('all eight requested templates, generic page and 404 compile from actual HTML', () => {
  assert.equal(Object.keys(bundle.trees).length, 10)
  for (const page of pageIds) assert.ok(bundle.trees[page].length > 0)
  assert.equal(bundle.manifest.entries.productDetail, 'products/context.html')
  assert.equal(bundle.manifest.entries.newsDetail, 'news/context.html')
  assert.equal(bundle.manifest.entries.solutionDetail, 'solution/context.html')
})

test('every registered page resolves in both languages with real bindings', () => {
  for (const locale of locales) for (const route of bundle.routes.routes) {
    const paths = route.model && route.path.includes(':slug') ? bundle.mock[locale][route.model].map(entry => route.path.replace(':slug', entry.slug)) : [route.path]
    for (const pathname of paths) {
      const context = resolvePage(bundle, locale, pathname.split('/').filter(Boolean))!
      assert.ok(context)
      assert.ok(context.page.title)
      assert.ok(context.page.description)
      function walk(nodes: typeof bundle.trees.home) {
        for (const node of nodes) {
          if (typeof node === 'string') continue
          for (const name of ['text', 'href', 'src', 'alt']) if (node.attrs[`data-cms-${name}`]) assert.equal(typeof binding(context, node.attrs[`data-cms-${name}`]), 'string')
          walk(node.children)
        }
      }
      walk(bundle.trees[route.page])
    }
  }
})

test('pagination is stable, complete and does not duplicate entries', () => {
  const first = resolvePage(bundle, 'zh', ['products'])!
  const second = resolvePage(bundle, 'zh', ['products'], { page: '2' })!
  assert.equal(first.total, 6)
  assert.equal(first.entries.length, 4)
  assert.equal(second.entries.length, 2)
  assert.equal(new Set([...first.entries, ...second.entries].map(entry => entry.slug)).size, 6)
  assert.equal(listUrl(second), '/zh/products?page=2')
})

test('search, category filters, empty results and URL state work without writes', () => {
  const category = resolvePage(bundle, 'zh', ['products'], { category: 'sheet' })!
  assert.equal(category.total, 2)
  const search = resolvePage(bundle, 'en', ['products'], { q: 'POM' })!
  assert.equal(search.total, 1)
  assert.equal(search.entries[0].slug, 'machined-pom')
  const empty = resolvePage(bundle, 'zh', ['products'], { q: 'no-such-product' })!
  assert.equal(empty.entries.length, 0)
  assert.equal(listUrl(category, { category: '', page: 1 }), '/zh/products')
})

test('unknown routes, unknown categories and invalid pagination fail closed', () => {
  for (const page of ['0', '-1', '1.5', '99', 'Infinity', '1e2', '0001']) assert.equal(resolvePage(bundle, 'zh', ['products'], { page }), null)
  assert.equal(resolvePage(bundle, 'zh', ['products'], { page: ['1', '2'] }), null)
  assert.equal(resolvePage(bundle, 'zh', ['products'], { category: 'other-tenant' }), null)
  assert.equal(resolvePage(bundle, 'zh', ['products', 'missing']), null)
  assert.equal(resolvePage(bundle, 'zh', ['products', 'uhmwpe-sheet', 'extra']), null)
  assert.equal(resolvePage(bundle, 'zh', ['admin']), null)
  assert.equal(resolvePage(bundle, 'zh', ['products', 'uhmwpe-sheet'], { page: '2' }), null)
})

test('SEO is per page, preview remains noindex, pagination uses its own canonical', () => {
  const titles = new Set<string>()
  for (const locale of locales) for (const pathname of [[], ['products'], ['products', 'uhmwpe-sheet'], ['news'], ['news', 'drawing-checklist'], ['solution'], ['solution', 'conveyor-guidance'], ['contact']]) {
    const metadata = pageMetadata(bundle, resolvePage(bundle, locale, pathname)!)
    assert.deepEqual(metadata.robots, { index: false, follow: false })
    assert.ok(String(metadata.title).length > 0)
    titles.add(String(metadata.title))
    assert.equal(Object.keys(metadata.alternates!.languages!).length, 3)
  }
  assert.equal(titles.size, 16)
  assert.equal(pageMetadata(bundle, resolvePage(bundle, 'en', ['products'], { page: '2' })!).alternates!.canonical, `${previewOrigin}/en/products?page=2`)
})

test('hreflang excludes a translation that does not exist', () => {
  const altered = structuredClone(bundle)
  altered.mock.en.products = altered.mock.en.products.filter(entry => entry.slug !== 'uhmwpe-sheet')
  const metadata = pageMetadata(altered, resolvePage(altered, 'zh', ['products', 'uhmwpe-sheet'])!)
  assert.deepEqual(Object.keys(metadata.alternates!.languages!), ['zh', 'x-default'])
})

test('structured data matches visible facts without fabricated commercial claims', () => {
  const product = structuredData(bundle, resolvePage(bundle, 'zh', ['products', 'uhmwpe-sheet'])!)
  const main = product['@graph'].find(entity => entity['@type'] === 'Product')!
  assert.equal(main.name, bundle.mock.zh.products[0].title)
  for (const field of ['offers', 'review', 'aggregateRating', 'award']) assert.equal(field in main, false)
  const article = structuredData(bundle, resolvePage(bundle, 'en', ['news', 'drawing-checklist'])!)['@graph'].find(entity => entity['@type'] === 'Article')!
  assert.equal(article.datePublished, '2026-09-14')
  assert.equal(article.dateModified, '2026-09-14')
  const list = structuredData(bundle, resolvePage(bundle, 'en', ['products'], { page: '2' })!)['@graph'].find(entity => entity['@type'] === 'CollectionPage')!
  assert.equal((list.mainEntity as { itemListElement: { position: number }[] }).itemListElement[0].position, 5)
})

test('JSON-LD cannot break out of its script element', () => {
  const value = { title: '</script><script>alert(1)</script>', text: '\u2028\u2029' }
  const serialized = serializeJsonLd(value)
  assert.ok(!serialized.includes('<'))
  assert.deepEqual(JSON.parse(serialized), value)
})

test('route construction rejects untrusted slugs and unsafe links', () => {
  for (const url of ['javascript:alert(1)', '//evil.example', '/\\evil.example', '/\nunsafe', 'https://evil.example']) assert.equal(validLocalUrl(url), false)
  assert.equal(validLocalUrl('/zh/products?q=polymer'), true)
  assert.equal(validLocalUrl('#requirements'), true)
  assert.throws(() => entryUrl('zh', 'products', '../admin'))
  assert.throws(() => entryUrl('zh', 'unknown', 'example'))
})

test('compiler rejects code, events, style, unsafe bindings and path traversal', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'cms-template-safety-'))
  try {
    for (const source of ['<script>alert(1)</script>', '<img src="/image.svg" onerror="alert(1)">', '<p style="color:red">Unsafe</p>', '<a href="javascript:alert(1)">Unsafe</a>', '<div data-cms-component="unregistered"></div>', '<p data-cms-text="process.env.SECRET"></p>', '<a data-cms-href="copy.homeTitle">Unsafe</a>', '<img data-cms-src="copy.homeTitle">']) {
      await writeFile(path.join(temp, 'test.html'), source)
      await assert.rejects(compileHtml(temp, 'test.html'))
    }
    await assert.rejects(compileHtml(temp, '../test.html'))
    await writeFile(path.join(temp, 'first.html'), '<template data-cms-include="second.html"></template>')
    await writeFile(path.join(temp, 'second.html'), '<template data-cms-include="first.html"></template>')
    await assert.rejects(compileHtml(temp, 'first.html'), /Cyclic/)
    await symlink(path.join(directory, 'index.html'), path.join(temp, 'outside.html'))
    await assert.rejects(compileHtml(temp, 'outside.html'), /escapes/)
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('package validation rejects missing translations, duplicate routes and model mismatches', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'cms-template-contract-'))
  try {
    await cp(directory, temp, { recursive: true })
    const source = JSON.parse(await readFile(path.join(temp, 'mock/zh.json'), 'utf8'))
    delete source.copy.homeTitle
    await writeFile(path.join(temp, 'mock/zh.json'), JSON.stringify(source))
    await assert.rejects(compilePackage(temp), /Missing zh translation/)
    await cp(path.join(directory, 'mock/zh.json'), path.join(temp, 'mock/zh.json'))
    const routes = structuredClone(bundle.routes)
    routes.routes.push(routes.routes[0])
    await writeFile(path.join(temp, 'routes.json'), JSON.stringify(routes))
    await assert.rejects(compilePackage(temp), /Duplicate routes/)
    routes.routes.pop()
    routes.routes.find(route => route.page === 'newsList')!.model = 'products'
    await writeFile(path.join(temp, 'routes.json'), JSON.stringify(routes))
    await assert.rejects(compilePackage(temp), /Invalid content model/)
  } finally { await rm(temp, { recursive: true, force: true }) }
})
