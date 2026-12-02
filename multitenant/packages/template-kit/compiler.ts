import { readFile, realpath } from 'node:fs/promises'
import path from 'node:path'
import { load } from 'cheerio'
import type { AnyNode, Element } from 'domhandler'
import { componentNames, locales, manifestSchema, mockSchema, pageIds, routesSchema, seoSchema, settingsSchema, type TemplateNode, type TemplatePackage } from './contracts'
import { compositionManifestSchema, compositionPageIds, layoutSlots, validateComposition, type CompositionPackage } from './composition'

const tags = new Set('a article aside blockquote br button caption dd details div dl dt em figcaption figure h1 h2 h3 h4 header hr img li main nav ol p section small span strong summary table tbody td th thead time tr ul footer template'.split(' '))
const attributes = new Set('class id role href src alt width height loading decoding aria-label aria-hidden tabindex datetime type scope'.split(' '))
const bindings = new Set(['data-cms-text', 'data-cms-href', 'data-cms-src', 'data-cms-alt'])
const safeBinding = /^(?:copy\.[A-Za-z]+|brand\.(?:name|descriptor|email|location)|page\.(?:title|description|kicker)|entry\.(?:title|summary|image|imageAlt|categoryLabel|code)|links\.(?:home|products|news|solutions|contact|about))$/

export function validLocalUrl(value: string) {
  return /^(?:\/(?!\/)[^\\\s]*|#[a-z][a-z0-9-]*)$/.test(value) && !/[<>\u0000-\u001f]/.test(value)
}

export async function compileHtml(directory: string, filename: string, stack: string[] = [], mode: 'standard' | 'composition' = 'standard'): Promise<TemplateNode[]> {
  if (!/^[a-z0-9][a-z0-9/-]*\.html$/.test(filename) || filename.includes('//')) throw new Error(`Invalid template path: ${filename}`)
  if (stack.includes(filename) || stack.length > 12) throw new Error(`Cyclic or excessive includes: ${[...stack, filename].join(' → ')}`)
  const root = await realpath(directory)
  const resolved = await realpath(path.join(root, filename))
  if (!resolved.startsWith(`${root}${path.sep}`)) throw new Error('Template escapes package directory')
  const source = await readFile(resolved, 'utf8')
  if (/<\s*(?:script|style|iframe|html|head|body|link|meta|!doctype)\b/i.test(source)) throw new Error(`Forbidden document or executable tag: ${filename}`)
  const document = load(source, {}, false)
  async function convert(nodes: AnyNode[]): Promise<TemplateNode[]> {
    const result: TemplateNode[] = []
    for (const node of nodes) {
      if (node.type === 'text') { result.push(node.data); continue }
      if (node.type === 'comment') continue
      if (node.type !== 'tag') throw new Error(`Unsupported node in ${filename}`)
      const element = node as Element
      if (!tags.has(element.name)) throw new Error(`Forbidden tag: ${element.name}`)
      const attrs = { ...element.attribs }
      if (attrs['data-cms-include']) {
        if (element.name !== 'template' || Object.keys(attrs).length !== 1 || document(element).html()?.trim()) throw new Error('Includes must use an otherwise empty template element')
        result.push(...await compileHtml(root, attrs['data-cms-include'], [...stack, filename], mode))
        continue
      }
      if (mode === 'composition' && attrs['data-cms-slot']) {
        if (element.name !== 'template' || Object.keys(attrs).length !== 1 || document(element).html()?.trim()) throw new Error('Slots must use an otherwise empty template element')
        if (!(layoutSlots as readonly string[]).includes(attrs['data-cms-slot'])) throw new Error(`Unknown layout slot: ${attrs['data-cms-slot']}`)
        result.push({ tag: 'template', attrs, children: [] })
        continue
      }
      if (mode === 'composition' && (element.name === 'template' || Object.keys(attrs).some(name => name.startsWith('data-cms-')))) throw new Error('Composition supports only registered slots and includes')
      for (const [name, value] of Object.entries(attrs)) {
        if (bindings.has(name)) {
          if (!safeBinding.test(value)) throw new Error(`Unknown binding: ${value}`)
          if (name === 'data-cms-href' && !value.startsWith('links.')) throw new Error('Links must use registered route bindings')
          if (name === 'data-cms-src' && value !== 'entry.image') throw new Error('Images must use validated media bindings')
        } else if (name === 'data-cms-visible') {
          if (!['settings.showNews', 'settings.showSolutions', 'settings.showPreviewNotice'].includes(value)) throw new Error(`Unknown visibility field: ${value}`)
        } else if (name === 'data-cms-component') {
          if (!(componentNames as readonly string[]).includes(value)) throw new Error(`Unknown component: ${value}`)
        } else if (!attributes.has(name)) throw new Error(`Forbidden attribute: ${name}`)
        if (name === 'href' && !validLocalUrl(value)) throw new Error(`Unsafe link: ${value}`)
        if (name === 'src' && !/^\/template-assets\/images\/[a-z-]+\.svg$/.test(value)) throw new Error(`Unsafe image: ${value}`)
      }
      if (attrs['data-cms-text'] && attrs['data-cms-component']) throw new Error('Text and component bindings cannot share an element')
      result.push({ tag: element.name, attrs, children: await convert(element.children) })
    }
    return result
  }
  return convert(document.root().contents().toArray())
}

export async function compileCompositionPackage(directory: string): Promise<CompositionPackage> {
  const manifest = compositionManifestSchema.parse(JSON.parse(await readFile(path.join(directory, 'template.json'), 'utf8')))
  const trees = {} as CompositionPackage['trees']
  for (const slot of layoutSlots) await compileHtml(directory, manifest.partials[slot], [], 'composition')
  for (const page of compositionPageIds) {
    trees[page] = await compileHtml(directory, manifest.entries[page], [], 'composition')
    validateComposition(trees[page])
  }
  return { manifest, trees }
}

export async function compilePackage(directory: string): Promise<TemplatePackage> {
  async function json(filename: string) { return JSON.parse(await readFile(path.join(directory, filename), 'utf8')) }
  const manifest = manifestSchema.parse(await json('template.json'))
  const routes = routesSchema.parse(await json('routes.json'))
  const seo = seoSchema.parse(await json('seo.json'))
  const settings = settingsSchema.parse(await json('defaults.json'))
  if (new Set(manifest.locales).size !== manifest.locales.length) throw new Error('Duplicate locales')
  if (new Set(routes.routes.map(route => route.path)).size !== routes.routes.length) throw new Error('Duplicate routes')
  if (new Set(routes.routes.map(route => route.page)).size !== routes.routes.length) throw new Error('Duplicate logical pages')
  const models = { productList: 'products', productDetail: 'products', newsList: 'articles', newsDetail: 'articles', solutionList: 'solutions', solutionDetail: 'solutions', pageDetail: 'pages' } as Record<string, string>
  for (const route of routes.routes) {
    if (/^\/(admin|api|_next)(\/|$)/.test(route.path)) throw new Error('Reserved route')
    if (route.path.includes(':slug') !== route.page.endsWith('Detail')) throw new Error(`Invalid detail mapping: ${route.path}`)
    if (!manifest.entries[route.page]) throw new Error(`Missing entry: ${route.page}`)
    if (route.model !== models[route.page] || (route.model && !manifest.models.includes(route.model))) throw new Error(`Invalid content model for ${route.page}`)
  }
  for (const page of pageIds.filter(page => page !== 'notFound')) if (!routes.routes.some(route => route.page === page)) throw new Error(`Missing route for ${page}`)
  const trees = {} as TemplatePackage['trees']
  for (const page of pageIds) trees[page] = await compileHtml(directory, manifest.entries[page])
  const mock = {} as TemplatePackage['mock']
  for (const locale of locales) {
    mock[locale] = mockSchema.parse(await json(`mock/${locale}.json`))
    if (mock[locale].locale !== locale) throw new Error('Mock locale mismatch')
    for (const model of ['products', 'articles', 'solutions', 'pages'] as const) {
      const entries = mock[locale][model]
      if (new Set(entries.map(entry => entry.slug)).size !== entries.length) throw new Error(`Duplicate ${model} slugs`)
      for (const entry of entries) {
        if (new Set(entry.sections.map(section => section.id)).size !== entry.sections.length) throw new Error('Duplicate section anchors')
        for (const related of entry.relatedProducts) if (!mock[locale].products.some(product => product.slug === related)) throw new Error(`Missing related product: ${related}`)
        const imagePath = await realpath(path.join(directory, entry.image.replace('/template-assets/', 'assets/')))
        if (!imagePath.startsWith(`${await realpath(directory)}${path.sep}`)) throw new Error('Image escapes package directory')
      }
    }
  }
  function check(nodes: TemplateNode[]) {
    for (const node of nodes) {
      if (typeof node === 'string') continue
      for (const [attribute, value] of Object.entries(node.attrs)) {
        if (bindings.has(attribute) && value.startsWith('copy.')) for (const locale of locales) if (!(value.slice(5) in mock[locale].copy)) throw new Error(`Missing ${locale} translation: ${value}`)
        if (attribute === 'data-cms-component' && !(manifest.components as readonly string[]).includes(value)) throw new Error(`Undeclared component: ${value}`)
      }
      check(node.children)
    }
  }
  Object.values(trees).forEach(check)
  return { manifest, routes, seo, settings, trees, mock }
}
