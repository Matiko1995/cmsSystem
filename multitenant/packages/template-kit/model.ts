import type { Entry, Locale, MockSite, PageId, TemplatePackage, TemplateSite } from './contracts'

export type PageContext = {
  locale: Locale; languages: Locale[]; pageId: PageId; pathname: string; copy: TemplateSite['copy']; brand: TemplateSite['brand']; site: TemplateSite; preview?: boolean;
  page: { title: string; description: string; kicker: string }; seo?: { title: string; description: string; keywords: string }; entry?: Entry;
  entries: Entry[]; allEntries: Entry[]; total: number; pageNumber: number; totalPages: number;
  query: string; category: string; model?: 'products' | 'articles' | 'solutions' | 'pages';
  links: Record<'home' | 'products' | 'news' | 'solutions' | 'contact' | 'about', string>;
  paths: Record<'products' | 'articles' | 'solutions' | 'pages', string>; origin?: string;
}

export function entryUrl(locale: Locale, model: string, slug: string, pathOverrides: Partial<Record<'products' | 'articles' | 'solutions' | 'pages', string>> = {}) {
  const defaults = { products: 'products', articles: 'news', solutions: 'solution', pages: 'page' }
  const collection = Object.hasOwn(pathOverrides, model) ? pathOverrides[model as keyof typeof pathOverrides] : defaults[model as keyof typeof defaults]
  if ((collection === undefined || collection === null) || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) throw new Error('Invalid entry URL')
  if (model === 'pages' && collection === '') return `/${locale}/${slug}`
  return `/${locale}/${collection}/${slug}`
}

export function contextEntryUrl(context: PageContext, model: string, slug: string) {
  return entryUrl(context.locale, model, slug, context.paths)
}

export function resolvePage(bundle: TemplatePackage, locale: Locale, segments: string[], search: Record<string, string | string[] | undefined> = {}): PageContext | null {
  if (!bundle.manifest.locales.includes(locale)) return null
  const routePath = `/${segments.join('/')}`
  const route = bundle.routes.routes.find(candidate => candidate.path.includes(':slug') ? routePath.startsWith(candidate.path.replace(':slug', '')) && segments.length === 2 : candidate.path === routePath)
  if (!route) return null
  const site = bundle.mock[locale]
  const allEntries = route.model ? [...site[route.model]].sort((first, second) => second.date.localeCompare(first.date) || first.slug.localeCompare(second.slug)) : []
  const entry = route.path.includes(':slug') ? allEntries.find(candidate => candidate.slug === segments[1]) : undefined
  if (route.path.includes(':slug') && !entry) return null
  const query = typeof search.q === 'string' ? search.q.trim().slice(0, 100) : ''
  const category = typeof search.category === 'string' ? search.category.slice(0, 50) : ''
  const pageValue = search.page ?? '1'
  if (typeof pageValue !== 'string' || !/^[1-9]\d{0,5}$/.test(pageValue)) return null
  const pageNumber = Number(pageValue)
  if (!route.page.endsWith('List') && (pageNumber !== 1 || query || category)) return null
  const filtered = allEntries.filter(candidate => (!category || candidate.category === category) && (!query || `${candidate.title} ${candidate.summary} ${candidate.code}`.toLocaleLowerCase(locale).includes(query.toLocaleLowerCase(locale))))
  const totalPages = Math.max(1, Math.ceil(filtered.length / bundle.settings.pageSize))
  if (pageNumber > totalPages || (category && !allEntries.some(candidate => candidate.category === category))) return null
  const prefix = route.page.startsWith('product') ? 'products' : route.page.startsWith('news') ? 'news' : route.page.startsWith('solution') ? 'solutions' : route.page === 'pageDetail' ? 'about' : route.page
  return {
    locale, preview: true, languages: bundle.manifest.locales.filter(alternate => !entry || (route.model && bundle.mock[alternate][route.model].some(candidate => candidate.slug === entry.slug))),
    pageId: route.page, pathname: `/${locale}${routePath === '/' ? '' : routePath}`,
    copy: site.copy, brand: site.brand, site, entry, allEntries, entries: filtered.slice((pageNumber - 1) * bundle.settings.pageSize, pageNumber * bundle.settings.pageSize),
    total: filtered.length, pageNumber, totalPages, query, category, model: route.model,
    page: { title: entry?.title ?? site.copy[`${prefix}Title`], description: entry?.summary ?? site.copy[`${prefix}Description`], kicker: entry?.categoryLabel ?? site.copy[`${prefix}Kicker`] },
    links: { home: `/${locale}`, products: `/${locale}/products`, news: `/${locale}/news`, solutions: `/${locale}/solution`, contact: `/${locale}/contact`, about: `/${locale}/page/about` },
    paths: { products: 'products', articles: 'news', solutions: 'solution', pages: 'page' },
  }
}

export function listUrl(context: PageContext, overrides: { page?: number; category?: string; q?: string } = {}) {
  const parameters = new URLSearchParams()
  const query = overrides.q ?? context.query
  const category = overrides.category ?? context.category
  const page = overrides.page ?? context.pageNumber
  if (query) parameters.set('q', query)
  if (category && !context.pathname.endsWith(`/category/${category}`)) parameters.set('category', category)
  if (page > 1) parameters.set('page', String(page))
  return `${context.pathname}${parameters.size ? `?${parameters}` : ''}`
}

export function binding(context: PageContext, key: string): string {
  const [group, field] = key.split('.')
  const source = { copy: context.copy, brand: context.brand, page: context.page, entry: context.entry, links: context.links }[group]
  if (!source || !Object.hasOwn(source, field)) throw new Error(`Unavailable binding: ${key}`)
  const value = (source as Record<string, unknown>)[field]
  if (typeof value !== 'string') throw new Error(`Non-text binding: ${key}`)
  return value
}
