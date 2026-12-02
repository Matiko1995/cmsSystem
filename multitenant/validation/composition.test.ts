import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cp, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { load } from 'cheerio'
import { compileCompositionPackage, compileHtml } from '../packages/template-kit/compiler'
import { compositionPageFor, compositionPageIds, validateComposition, type LayoutSlot } from '../packages/template-kit/composition'
import { CompositionView } from '../packages/template-kit/composition-view'
import { splitHomeBlocks } from '../packages/core/home-layout'
import type { SiteData } from '../packages/core/types'

const directory = path.resolve(import.meta.dirname, '../templates/zhongchen-industrial')
const bundle = await compileCompositionPackage(directory)
const seed = JSON.parse(await readFile(path.resolve(directory, '../../packages/core/seed/zhongchen.json'), 'utf8')) as SiteData
const slots = { header: 'HEADER', banner: 'BANNER', context: 'CONTENT', footer: 'FOOTER' }
const render = (nodes = bundle.trees.home, content = slots) => renderToStaticMarkup(createElement(CompositionView, { nodes, slots: content }))

test('all Zhongchen entries render four shared HTML fragments, not inert template elements', () => {
  assert.equal(Object.keys(bundle.trees).length, compositionPageIds.length)
  for (const page of compositionPageIds) {
    validateComposition(bundle.trees[page])
    const html = render(bundle.trees[page])
    const document = load(html)
    assert.equal(document('main#main-content').length, 1)
    assert.equal(document('main').text().replace(/\s/g, ''), 'BANNERCONTENT')
    assert.ok(html.indexOf('HEADER') < html.indexOf('<main'))
    assert.ok(html.indexOf('FOOTER') > html.indexOf('</main>'))
    assert.doesNotMatch(html, /<template|data-cms-(include|slot)/)
  }
})

test('changing shared header HTML changes all pages; a page-specific include remains isolated', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'cms-composition-reuse-'))
  try {
    await cp(directory, temp, { recursive: true })
    await writeFile(path.join(temp, 'header.html'), '<p class="shared-notice">Shared header change</p><template data-cms-slot="header"></template>')
    const shared = await compileCompositionPackage(temp)
    for (const page of compositionPageIds) assert.match(render(shared.trees[page]), /Shared header change/)
    await writeFile(path.join(temp, 'products/list.html'), '<template data-cms-include="header.html"></template><main id="main-content"><p>Product-only layout</p><template data-cms-include="context.html"></template></main><template data-cms-include="footer.html"></template>')
    const customized = await compileCompositionPackage(temp)
    assert.match(render(customized.trees.productList), /Product-only layout/)
    assert.doesNotMatch(render(customized.trees.productList), /BANNER/)
    assert.doesNotMatch(render(customized.trees.newsList), /Product-only layout/)
    assert.match(render(customized.trees.newsList), /BANNER/)
  } finally { await rm(temp, { recursive: true, force: true }) }
})

test('reused layout never caches tenant content and text stays escaped', () => {
  const before = JSON.stringify(bundle)
  const first = render(bundle.trees.home, { ...slots, header: 'ZHONGCHEN', context: '<script>alert(1)</script>' })
  const second = render(bundle.trees.home, { ...slots, header: 'SECOND TENANT', context: 'Own content' })
  assert.match(first, /&lt;script&gt;/)
  assert.doesNotMatch(second, /ZHONGCHEN|alert/)
  assert.equal(JSON.stringify(bundle), before)
})

test('banner splitting preserves CMS order without duplicate or lost blocks in both languages', () => {
  for (const locale of ['en', 'zh'] as const) {
    const blocks = seed.home[locale].blocks
    const before = JSON.stringify(blocks)
    const parts = splitHomeBlocks(blocks)
    assert.equal(parts.banner.length, 1)
    assert.equal(parts.banner[0].id, 'zc-hero')
    assert.deepEqual([...parts.banner, ...parts.context], blocks)
    assert.equal(JSON.stringify(blocks), before)
    const reordered = [...blocks.slice(1), blocks[0]]
    assert.deepEqual(splitHomeBlocks(reordered), { banner: [], context: reordered })
    assert.deepEqual(splitHomeBlocks(parts.banner), { banner: parts.banner, context: [] })
  }
  assert.deepEqual(splitHomeBlocks([]), { banner: [], context: [] })
})

test('public routes select their own layout while content resolution stays in the CMS', () => {
  assert.equal(compositionPageFor([]), 'home')
  assert.equal(compositionPageFor(['products']), 'productList')
  assert.equal(compositionPageFor(['products', 'sheet']), 'productDetail')
  assert.equal(compositionPageFor(['articles']), 'newsList')
  assert.equal(compositionPageFor(['articles', 'guide']), 'newsDetail')
  assert.equal(compositionPageFor(['contact']), 'contact')
  assert.equal(compositionPageFor(['category', 'materials']), 'categoryList')
  assert.equal(compositionPageFor(['capability']), 'homeBlock')
  assert.equal(compositionPageFor(['about']), 'pageDetail')
})

test('composition rejects missing, repeated or misplaced slots and invalid main landmarks', () => {
  for (const slot of ['header', 'context', 'footer'] as LayoutSlot[]) {
    const nodes = structuredClone(bundle.trees.home)
    function remove(children: typeof nodes) {
      for (let index = children.length - 1; index >= 0; index--) {
        const node = children[index]
        if (typeof node === 'string') continue
        if (node.attrs['data-cms-slot'] === slot) children.splice(index, 1)
        else remove(node.children)
      }
    }
    remove(nodes)
    assert.throws(() => validateComposition(nodes), /requires exactly one/)
  }
  const header = { tag: 'template', attrs: { 'data-cms-slot': 'header' }, children: [] }
  assert.throws(() => validateComposition([...bundle.trees.home, header]), /exactly one header/)
  assert.throws(() => validateComposition([...bundle.trees.home, { tag: 'main', attrs: { id: 'another-main' }, children: [] }]), /one main/)
  assert.throws(() => validateComposition([...bundle.trees.home, { tag: 'div', attrs: { id: 'main-content' }, children: [] }]), /Duplicate layout id/)
  assert.throws(() => validateComposition([{ tag: 'main', attrs: { id: 'main-content' }, children: [header] }]), /Invalid main placement/)
})

test('composition keeps include traversal, script, unknown-slot and attribute protections', async () => {
  const temp = await mkdtemp(path.join(tmpdir(), 'cms-composition-safety-'))
  try {
    for (const source of [
      '<script>alert(1)</script>',
      '<p onclick="alert(1)">Unsafe</p>',
      '<p style="position:fixed">Unsafe</p>',
      '<template data-cms-slot="database"></template>',
      '<template data-cms-slot="header" onclick="alert(1)"></template>',
      '<template data-cms-slot="header"><span>Ignored content</span></template>',
      '<template data-cms-include="header.html"><script>alert(1)</script></template>',
      '<template data-cms-text="brand.name"></template>',
      '<a href="javascript:alert(1)">Unsafe</a>',
      '<template data-cms-include="../outside.html"></template>',
      '<template data-cms-include="missing.html"></template>',
    ]) {
      await writeFile(path.join(temp, 'unsafe.html'), source)
      await assert.rejects(compileHtml(temp, 'unsafe.html', [], 'composition'))
    }
    await writeFile(path.join(temp, 'loop.html'), '<template data-cms-include="loop.html"></template>')
    await assert.rejects(compileHtml(temp, 'loop.html', [], 'composition'), /Cyclic/)
    await symlink(path.join(directory, 'header.html'), path.join(temp, 'outside.html'))
    await assert.rejects(compileHtml(temp, 'outside.html', [], 'composition'), /escapes/)
    await assert.rejects(compileHtml(directory, 'header.html'), /Forbidden attribute/)
  } finally { await rm(temp, { recursive: true, force: true }) }
})
