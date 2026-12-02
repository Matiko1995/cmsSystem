import { z } from 'zod'

export const locales = ['en', 'zh'] as const
export const pageIds = ['home', 'productList', 'productDetail', 'newsList', 'newsDetail', 'solutionList', 'solutionDetail', 'contact', 'pageDetail', 'notFound'] as const
export const componentNames = ['navigation', 'language-switch', 'breadcrumbs', 'home-products', 'home-news', 'home-solutions', 'filters', 'listing', 'pagination', 'specifications', 'variants', 'content-sections', 'article-meta', 'related-products', 'related-news', 'related-solutions', 'adjacent-links', 'inquiry-form', 'faq'] as const
const templatePath = z.string().regex(/^[a-z0-9][a-z0-9/-]*\.html$/).refine(value => !value.includes('//'))
const pageEntries = Object.fromEntries(pageIds.map(page => [page, templatePath])) as Record<typeof pageIds[number], typeof templatePath>
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
export const manifestSchema = z.object({
  id: slug, name: z.string().min(1), version: z.string().regex(/^\d+\.\d+\.\d+$/), rendererContract: z.literal(1),
  locales: z.array(z.enum(locales)).min(1), models: z.array(z.enum(['products', 'articles', 'solutions', 'pages'])),
  entries: z.object(pageEntries).strict(), routes: z.literal('routes.json'), seo: z.literal('seo.json'),
  settingsSchema: z.literal('settings.schema.json'), defaults: z.literal('defaults.json'),
  components: z.array(z.enum(componentNames)),
}).strict()
export const routesSchema = z.object({
  localePrefix: z.literal('always'),
  routes: z.array(z.object({ path: z.string().regex(/^\/(?:[a-z]+(?:\/:slug)?)?$/), page: z.enum(pageIds), model: z.enum(['products', 'articles', 'solutions', 'pages']).optional() }).strict()),
}).strict()
export const seoSchema = z.object({
  titleSeparator: z.string().min(1), defaultRobots: z.literal('index,follow'),
  previewRobots: z.literal('noindex,nofollow'),
  pages: z.record(z.enum(pageIds), z.enum(['WebPage', 'CollectionPage', 'Product', 'Article', 'ContactPage', 'AboutPage'])),
}).strict()
export const settingsSchema = z.object({
  brandColor: z.string().regex(/^#[0-9a-fA-F]{6}$/), accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  pageSize: z.number().int().min(1).max(24), showNews: z.boolean(), showSolutions: z.boolean(), showPreviewNotice: z.boolean(),
}).strict()
const sectionSchema = z.object({ id: slug, title: z.string().min(1), paragraphs: z.array(z.string().min(1)).min(1) }).strict()
export const entrySchema = z.object({
  slug, title: z.string().min(1), summary: z.string().min(1), category: slug, categoryLabel: z.string().min(1),
  image: z.string().regex(/^\/template-assets\/images\/[a-z-]+\.svg$/), imageAlt: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), updated: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  author: z.string().min(1), code: z.string().min(1), sections: z.array(sectionSchema).min(1),
  html: z.string().optional(),
  specifications: z.array(z.object({ label: z.string().min(1), value: z.string().min(1) }).strict()),
  variants: z.array(z.object({ id: z.string().min(1), modelNumber: z.string().min(1), label: z.string(), image: z.string().nullable(), specifications: z.array(z.object({ label: z.string(), value: z.string() }).strict()) }).strict()).default([]),
  relatedProducts: z.array(slug), faq: z.array(z.object({ question: z.string().min(1), answer: z.string().min(1) }).strict()),
}).strict()
export const mockSchema = z.object({
  locale: z.enum(locales), demo: z.literal(true),
  brand: z.object({ name: z.string().min(1), descriptor: z.string().min(1), email: z.literal('hello@example.invalid'), location: z.string().min(1) }).strict(),
  copy: z.record(z.string(), z.string()), products: z.array(entrySchema).min(1), articles: z.array(entrySchema).min(1), solutions: z.array(entrySchema).min(1), pages: z.array(entrySchema).min(1),
}).strict()
export type Locale = typeof locales[number]
export type PageId = typeof pageIds[number]
export type ComponentName = typeof componentNames[number]
export type Entry = z.infer<typeof entrySchema>
export type MockSite = z.infer<typeof mockSchema>
export type TemplateBrand = { name: string; descriptor: string; email: string; location: string }
export type TemplateSite = { locale: Locale; brand: TemplateBrand; copy: Record<string, string>; products: Entry[]; articles: Entry[]; solutions: Entry[]; pages: Entry[] }
export type TemplateNode = string | { tag: string; attrs: Record<string, string>; children: TemplateNode[] }
export type TemplatePackage = {
  manifest: z.infer<typeof manifestSchema>; routes: z.infer<typeof routesSchema>; seo: z.infer<typeof seoSchema>;
  settings: z.infer<typeof settingsSchema>; trees: Record<PageId, TemplateNode[]>; mock: Record<Locale, MockSite>;
}
