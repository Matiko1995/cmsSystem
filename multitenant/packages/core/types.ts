import { z } from 'zod'

export const locales = ['en', 'zh'] as const
export type Locale = typeof locales[number]
export type Localized<T = string> = Record<Locale, T>
export type Tenant = { id: string; schema: string; name: string; host: string; origin: string; theme: string; template?: string }
export type TreeNode = { tag: string; attrs: Record<string, string>; children: Array<TreeNode | string> }
export type HomeBlock = { id: string; type: 'hero' | 'products' | 'editorial'; tree: TreeNode }
export type HomeData = { version: 1; blocks: HomeBlock[]; header: TreeNode; footer: TreeNode }
export const treeSchema: z.ZodType<TreeNode> = z.lazy(() => z.object({ tag: z.string().max(20), attrs: z.record(z.string(), z.string().max(2000)), children: z.array(z.union([z.string().max(20000), treeSchema])).max(500) }))
export const blockSchema = z.object({ id: z.string().max(120), type: z.enum(['hero', 'products', 'editorial']), tree: treeSchema })

export const localizedText = z.object({ en: z.string().max(200000), zh: z.string().max(200000) })
export const seoSchema = z.object({ title: z.string().max(160).default(''), description: z.string().max(500).default(''), keywords: z.string().max(500).default('') })
export const productVariantSchema = z.object({
  id: z.uuid().optional(),
  modelNumber: z.string().trim().min(1).max(120),
  label: localizedText,
  image: z.uuid().nullable().default(null),
  specifications: z.array(z.object({ label: localizedText, value: localizedText })).max(40).default([]),
}).strict()
export type ProductVariant = z.infer<typeof productVariantSchema>
export const entrySchema = z.object({
  id: z.uuid().optional(),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160),
  title: localizedText,
  summary: localizedText,
  body: localizedText,
  status: z.enum(['draft', 'published']),
  categoryId: z.uuid().nullable().default(null),
  cover: z.uuid().nullable().default(null),
  blocks: z.object({ en: z.array(blockSchema).max(30), zh: z.array(blockSchema).max(30) }).optional(),
  specifications: z.array(z.object({ label: localizedText, value: localizedText })).max(80).default([]),
  variants: z.array(productVariantSchema).max(100).default([]).superRefine((variants, context) => {
    const models = new Set<string>()
    const ids = new Set<string>()
    variants.forEach((variant, index) => {
      const model = variant.modelNumber.toLocaleLowerCase()
      if (models.has(model)) context.addIssue({ code: 'custom', path: [index, 'modelNumber'], message: '同一产品不能使用重复型号' })
      models.add(model)
      if (variant.id && ids.has(variant.id)) context.addIssue({ code: 'custom', path: [index, 'id'], message: '变体标识重复' })
      if (variant.id) ids.add(variant.id)
    })
  }),
  seo: z.object({ en: seoSchema, zh: seoSchema }),
  publishedAt: z.iso.datetime().nullable().default(null),
})
export type EntryInput = z.infer<typeof entrySchema>
export type Entry = EntryInput & { id: string; revision: number; createdAt: string; updatedAt: string }
export const categorySchema = z.object({ id: z.uuid().optional(), parentId: z.uuid().nullable(), slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), name: localizedText, description: localizedText.optional(), kind: z.enum(['list', 'page']), sort: z.number().int().min(0), showInNav: z.boolean() })
export type Category = z.infer<typeof categorySchema> & { id: string }
export const settingsSchema = z.object({
  siteName: z.string().min(1).max(120), logo: z.uuid().nullable(),
  tagline: localizedText, email: z.union([z.email(), z.literal('')]), phone: z.string().max(100), whatsapp: z.string().regex(/^[0-9+\s-]*$/).max(100).default(''),
  address: localizedText, icp: z.string().max(100), copyright: localizedText,
  seo: z.object({ en: seoSchema, zh: seoSchema }),
  availableLocales: z.array(z.enum(locales)).min(1).optional(),
})
export type Settings = z.infer<typeof settingsSchema>
export type Media = { id: string; key: string; filename: string; mimeType: string; size: number; visibility: 'public' | 'private'; createdAt: string }
export type ContentKind = 'products' | 'articles' | 'pages'
export type SiteData = { settings: Settings; categories: Category[]; products: Entry[]; articles: Entry[]; pages: Entry[]; home: Localized<HomeData> }
export const contentKinds: ContentKind[] = ['products', 'articles', 'pages']
export function isLocale(value: string): value is Locale { return locales.includes(value as Locale) }
export function emptyEntry(): EntryInput {
  return { slug: '', title: { en: '', zh: '' }, summary: { en: '', zh: '' }, body: { en: '', zh: '' }, status: 'draft', categoryId: null, cover: null, specifications: [], variants: [], seo: { en: { title: '', description: '', keywords: '' }, zh: { title: '', description: '', keywords: '' } }, publishedAt: null }
}
