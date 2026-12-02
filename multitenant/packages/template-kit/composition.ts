import { z } from 'zod'
import { locales, pageIds, type TemplateNode } from './contracts'

export const layoutSlots = ['header', 'banner', 'context', 'footer'] as const
export const compositionPageIds = [...pageIds, 'homeBlock', 'categoryList'] as const
export type LayoutSlot = typeof layoutSlots[number]
export type CompositionPageId = typeof compositionPageIds[number]
const filename = z.string().regex(/^[a-z0-9][a-z0-9/-]*\.html$/).refine(value => !value.includes('//'))
export const compositionManifestSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  name: z.string().min(1),
  version: z.string().regex(/^\d+\.\d+\.\d+$/),
  rendererContract: z.literal(1),
  renderer: z.literal('cms-composition'),
  locales: z.array(z.enum(locales)).min(1),
  models: z.array(z.enum(['products', 'articles', 'pages'])),
  entries: z.record(z.enum(compositionPageIds), filename),
  partials: z.record(z.enum(layoutSlots), filename),
  routes: z.literal('routes.json'),
  seo: z.literal('seo.json'),
  defaults: z.literal('defaults.json'),
  source: z.string(),
}).strict()
export type CompositionPackage = {
  manifest: z.infer<typeof compositionManifestSchema>
  trees: Record<CompositionPageId, TemplateNode[]>
}

export function validateComposition(nodes: TemplateNode[]) {
  const counts = { header: 0, banner: 0, context: 0, footer: 0 }
  let mains = 0
  const ids = new Set<string>()
  function visit(children: TemplateNode[], insideMain = false) {
    for (const child of children) {
      if (typeof child === 'string') continue
      if (child.attrs.id) {
        if (ids.has(child.attrs.id)) throw new Error(`Duplicate layout id: ${child.attrs.id}`)
        ids.add(child.attrs.id)
      }
      if (child.tag === 'main') {
        mains++
        if (insideMain || child.attrs.id !== 'main-content') throw new Error('Layout must have one main#main-content')
      }
      const inMain = insideMain || child.tag === 'main'
      const slot = child.attrs['data-cms-slot'] as LayoutSlot | undefined
      if (slot) {
        counts[slot]++
        if ((slot === 'banner' || slot === 'context') !== inMain) throw new Error(`Invalid main placement for slot: ${slot}`)
      }
      visit(child.children, inMain)
    }
  }
  visit(nodes)
  if (mains !== 1) throw new Error('Layout must have one main#main-content')
  for (const slot of ['header', 'context', 'footer'] as const) if (counts[slot] !== 1) throw new Error(`Layout requires exactly one ${slot} slot`)
  if (counts.banner > 1) throw new Error('Layout permits at most one banner slot')
}

export function compositionPageFor(path: string[]): CompositionPageId {
  if (!path.length) return 'home'
  if (path[0] === 'products') return path.length === 1 ? 'productList' : 'productDetail'
  if (path[0] === 'articles') return path.length === 1 ? 'newsList' : 'newsDetail'
  if (path[0] === 'category') return 'categoryList'
  if (path[0] === 'contact') return 'contact'
  if (['applications', 'capability', 'material', 'process', 'quote', 'resources'].includes(path[0])) return 'homeBlock'
  return 'pageDetail'
}
