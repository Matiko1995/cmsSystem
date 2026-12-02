import { copyFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { load, type CheerioAPI } from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import { emptyEntry, type Entry, type HomeBlock, type HomeData, type SiteData, type TreeNode } from '../packages/core/types'

const args = process.argv.slice(2)
const source = args.find(value => !value.startsWith('--'))
if (!source) throw new Error('Usage: npm run source:import:canghan -- /absolute/path/to/canghan [--dry-run]')
const root = path.resolve(import.meta.dirname, '..')
const identifier = (value: string) => {
  const hex = createHash('sha256').update(`canghan:${value}`).digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}
const localized = (en: string) => ({ en, zh: '' })
const stamp = '2026-09-04T02:59:01.000Z'
const baseEntry = (kind: string, slug: string): Entry => ({ ...emptyEntry(), id: identifier(`${kind}:${slug}`), slug, revision: 1, createdAt: stamp, updatedAt: stamp, status: 'published', publishedAt: null })
const assetFiles: Array<{ id: string; filename: string; mimeType: string; size: number; sha256: string }> = []
for (const filename of (await readdir(path.join(source, 'assets/images'))).sort()) {
  if (!/^[a-zA-Z0-9_-]+\.(png|jpe?g|webp)$/i.test(filename)) continue
  const bytes = await readFile(path.join(source, 'assets/images', filename))
  const mimeType = filename.endsWith('.png') ? 'image/png' : filename.endsWith('.webp') ? 'image/webp' : 'image/jpeg'
  assetFiles.push({ id: identifier(`image:${filename}`), filename, mimeType, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') })
}
const mediaId = (src: string) => {
  const asset = assetFiles.find(item => src === `assets/images/${item.filename}`)
  if (!asset) throw new Error(`Missing or unsupported source image: ${src}`)
  return asset.id
}
const localLink = (href: string) => href.replace(/^index\.html/, '/').replace(/^(products|about|contact)\.html/, '/$1')
const documents: Record<string, CheerioAPI> = Object.fromEntries(await Promise.all(['index', 'products', 'about', 'contact'].map(async name => [name, load(await readFile(path.join(source, `${name}.html`), 'utf8'))])))
const productsDocument = documents.products
const categories = productsDocument('.product-line').toArray().map((element, sort) => {
  const section = productsDocument(element)
  const slug = section.attr('id')!
  return { id: identifier(`category:${slug}`), slug, parentId: null, name: localized(section.find('h2').first().text().trim()), description: localized(section.find('.product-line-head p').text().trim()), kind: 'list' as const, sort, showInNav: true }
})
const products: Entry[] = []
for (const section of productsDocument('.product-line').toArray()) {
  const category = categories.find(item => item.slug === productsDocument(section).attr('id'))!
  for (const element of productsDocument(section).find('article.prod-card').toArray()) {
    const card = productsDocument(element)
    const slug = new URL(card.find('a').attr('href')!, 'https://source.invalid').searchParams.get('product')!
    const title = card.find('h3').text().trim()
    const summary = card.find('.desc').text().trim()
    const product = { ...baseEntry('product', slug), title: localized(title), summary: localized(summary), body: localized(`<p>${card.find('.desc').html() || ''}</p>`), categoryId: category.id, cover: mediaId(card.find('img').attr('src')!), specifications: ['Brand', 'Model / series', 'Reference price'].map((label, index) => ({ label: localized(label), value: localized(card.find(['.brand-tag', '.model', '.price'][index]).text().trim()) })) }
    product.seo.en = { title: `${title} | CANGHAN`, description: summary, keywords: `${slug}, machine vision` }
    products.push(product)
  }
}
const styles = new Map<string, string>()
const fontFiles = (await readdir(path.join(source, 'assets/fonts'))).filter(filename => /^(?:inter|space-grotesk)-latin-(?:400|500|600|700)-normal\.woff2$/.test(filename)).sort()
const allowedTags = new Set(['section','div','span','p','a','h1','h2','h3','h4','ul','ol','li','strong','em','br','small','table','thead','tbody','tr','th','td','caption','sup','sub','b','article','img','figure','figcaption','dl','dt','dd','details','summary','svg','path','rect','circle','line','polyline','nav'])
function tree(node: AnyNode): TreeNode | string | null {
  if (node.type === 'text') return node.data.replace('four product families covering', 'product families and custom solutions covering')
  if (node.type !== 'tag') return null
  const element = node as Element
  if (!allowedTags.has(element.name)) throw new Error(`Unsupported source markup: ${element.name}; review before importing`)
  const attrs: Record<string, string> = {}
  for (const [key, value] of Object.entries(element.attribs)) {
    if (['class','id','title','role','alt','scope','colspan','viewBox','viewbox','d','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','x','y','x1','y1','x2','y2','width','height','rx','cx','cy','r','points'].includes(key) || key.startsWith('aria-')) attrs[key] = value
    if (key === 'href') attrs.href = localLink(value)
    if (key === 'style') { if (!styles.has(value)) styles.set(value, `ch-import-${styles.size}`); attrs.class = `${element.attribs.class || ''} ${styles.get(value)}`.trim() }
  }
  if (element.name === 'img') {
    const src = element.attribs.src || `assets/images/${element.attribs['data-imgs']?.split(',')[0]?.trim()}`
    attrs['data-media-id'] = mediaId(src)
  }
  if (element.attribs.class?.split(' ').includes('cat-grid')) return { tag: 'div', attrs: { class: 'cat-grid', 'data-component': 'categories' }, children: [] }
  return { tag: element.name, attrs, children: element.children.map(tree).filter((child): child is TreeNode | string => child !== null) }
}
function blocks(name: string): HomeBlock[] {
  const document = documents[name]
  return document('body > section').toArray().map((section, index) => ({ id: document(section).attr('id') || `${name}-${index + 1}`, type: index === 0 ? 'hero' : 'editorial', tree: tree(section) as TreeNode }))
}
const home: HomeData = { version: 1, blocks: blocks('index'), header: { tag:'div',attrs:{},children:[] }, footer: { tag:'div',attrs:{},children:[] } }
const about = { ...baseEntry('page', 'about'), title: localized('About Us'), summary: localized(documents.about('.page-hero p').text().trim()), blocks: { en: blocks('about'), zh: [] } }
about.seo.en = { title: documents.about('title').text(), description: documents.about('meta[name="description"]').attr('content') || '', keywords: '' }
const settings: SiteData['settings'] = { siteName: 'CANGHAN', logo: null, availableLocales: ['en'], tagline: localized('Intelligent Technology'), email: 'liuhuiya@canghan.net', phone: '', whatsapp: '+86 177 0157 4507', address: localized('Jiangsu, China'), icp: '', copyright: localized('© 2026 Suzhou Canghan Intelligent Technology Co., Ltd. All rights reserved.'), seo: { en: { title: documents.index('title').text(), description: documents.index('meta[name="description"]').attr('content') || '', keywords: 'machine vision, industrial cameras, code readers, 3D laser sensors, industrial lenses' }, zh: { title:'',description:'',keywords:'' } } }
const content: SiteData = { settings, categories, products, articles: [], pages: [about], home: { en: home, zh: { ...home, blocks: [] } } }
const manifest = { source: 'Matiko1995/canghan@3477383', pages: ['index.html','products.html','about.html','contact.html'], products: products.length, categories: categories.length, assetFiles, fontFiles }
console.log(JSON.stringify({ source:manifest.source, products:products.length, categories:categories.length, images:assetFiles.length, missingTranslations:['zh'], dryRun:args.includes('--dry-run') }, null, 2))
if (!args.includes('--dry-run')) {
  const themeDir = path.join(root, 'apps/storefront/public/themes/canghan')
  const assetDir = path.join(root, 'apps/storefront/server-assets/canghan')
  await mkdir(themeDir, { recursive:true })
  await mkdir(assetDir, { recursive:true })
  await mkdir(path.join(themeDir, 'fonts'), { recursive:true })
  await writeFile(path.join(root,'packages/core/seed/canghan.json'), `${JSON.stringify(content,null,2)}\n`)
  await writeFile(path.join(root,'packages/core/seed/canghan-media.json'), `${JSON.stringify(manifest,null,2)}\n`)
  const css = (await readFile(path.join(source,'assets/css/style.css'),'utf8')).replaceAll('../fonts/', './fonts/')
  await writeFile(path.join(themeDir,'style.css'), `${css}\n${[...styles].map(([declarations,className]) => `.${className}{${declarations}}`).join('\n')}\n`)
  for (const asset of assetFiles) await copyFile(path.join(source,'assets/images',asset.filename),path.join(assetDir,asset.filename))
  for (const filename of fontFiles) await copyFile(path.join(source, 'assets/fonts', filename), path.join(themeDir, 'fonts', filename))
}
