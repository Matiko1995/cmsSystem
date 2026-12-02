import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { load } from 'cheerio'
import type { Element, AnyNode } from 'domhandler'
import type { Entry, HomeData, Locale, SiteData, TreeNode } from '../packages/core/types'

const source = process.argv[2]
if (!source) throw new Error('Usage: npm run source:import -- /absolute/path/to/homepage')
const root = path.resolve(import.meta.dirname, '..')
const assets = path.join(root, 'apps/storefront/public/themes/zhongchen')
await mkdir(assets, { recursive: true })
const identifier = (value: string) => {
  const hex = createHash('sha256').update(value).digest('hex')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}
const content: SiteData = {
  settings: { siteName: 'ZCUHMWPE', logo: null, tagline: { en: 'UHMWPE Engineering Plastics', zh: '众晨 · 超高分子量聚乙烯工程塑料' }, email: '', phone: '', whatsapp: '', address: { en: '', zh: '' }, icp: '', copyright: { en: 'ZCUHMWPE. All rights reserved.', zh: '众晨 · 版权所有' }, seo: { en: { title: '', description: '', keywords: 'UHMWPE,wear liners,engineering plastics' }, zh: { title: '', description: '', keywords: '超高分子量聚乙烯,耐磨衬板,工程塑料' } } },
  categories: [], products: [], articles: [], pages: [], home: {} as SiteData['home'],
}
const productSlugs = new Set<string>()
for (const locale of ['en', 'zh'] as Locale[]) {
  const filename = path.join(source, locale === 'en' ? 'index.html' : 'zh/index.html')
  const document = load(await readFile(filename, 'utf8'))
  document('.zc-card--family').each((position, element) => {
    const card = document(element)
    const slug = new URL(card.attr('href')!, 'https://www.zcuhmwpe.com').pathname.split('/').filter(Boolean).at(-1)!
    productSlugs.add(slug)
    let product = content.products.find(entry => entry.slug === slug)
    if (!product) {
      const created: Entry = { id: identifier(slug), slug, title: { en: '', zh: '' }, summary: { en: '', zh: '' }, body: { en: '', zh: '' }, status: 'published', categoryId: null, cover: null, specifications: [], variants: [], seo: { en: { title: '', description: '', keywords: '' }, zh: { title: '', description: '', keywords: '' } }, publishedAt: null, revision: 1, createdAt: '2026-09-24T00:00:00.000Z', updatedAt: '2026-09-24T00:00:00.000Z' }
      content.products.push(created)
      product = created
    }
    const heading = card.find('.zc-card__title').clone()
    heading.find('.zc-card__idx').remove()
    product.title[locale] = heading.text().trim()
    product.summary[locale] = card.find('.zc-card__text').text().trim()
    product.body[locale] = `<p>${product.summary[locale]}</p><p>${locale === 'en' ? 'Send your application, required dimensions, quantity and drawings for a specification review. Final grade, tolerances, material documentation and lead time are confirmed in your quotation.' : '请提供使用工况、尺寸、数量及图纸，以便进行规格评估。具体牌号、公差、材料文件和交期以确认的报价为准。'}</p>`
    card.find('.zc-specs li').each((specIndex, spec) => {
      product!.specifications[specIndex] ??= { label: { en: `Specification ${specIndex + 1}`, zh: `规格 ${specIndex + 1}` }, value: { en: '', zh: '' } }
      product!.specifications[specIndex].value[locale] = document(spec).text().trim()
    })
    product.seo[locale] = { title: product.title[locale], description: product.summary[locale], keywords: '' }
  })
  document('.zc-res').each((position, element) => {
    const card = document(element)
    const slug = new URL(card.attr('href')!, 'https://www.zcuhmwpe.com').pathname.split('/').filter(Boolean).at(-1)!
    let article = content.articles.find(entry => entry.slug === slug)
    if (!article) {
      article = { ...structuredClone(content.products[0]), id: identifier(slug), slug, specifications: [], title: { en: '', zh: '' }, summary: { en: '', zh: '' }, body: { en: '', zh: '' } }
      content.articles.push(article)
    }
    article.title[locale] = card.find('h3').text().trim()
    article.summary[locale] = card.find('p').last().text().trim()
    article.body[locale] = `<p>${article.summary[locale]}</p><p>${locale === 'en' ? 'This resource was imported as a homepage excerpt. The complete technical article is awaiting editorial review; contact our team for application-specific advice.' : '此内容由原首页的技术文章摘要导入，完整正文待编辑审核。具体选材与加工问题请联系技术团队。'}</p>`
    article.seo[locale] = { title: article.title[locale], description: article.summary[locale], keywords: '' }
  })
  const localLink = (href: string) => {
    if (/^(mailto:|tel:)/.test(href)) return href
    if (href === '#' || href === '/en/' || href === '/zh/') return href === '/zh/' ? '/zh' : href === '/en/' ? '/en' : `/${locale}`
    if (href.startsWith('#')) return `/${locale}${href}`
    const parsed = new URL(href, 'https://www.zcuhmwpe.com')
    if (!['www.zcuhmwpe.com', 'zcuhmwpe.com', 'zhongchen.aifactory.website'].includes(parsed.hostname)) return parsed.protocol === 'https:' ? href : '#'
    if (parsed.pathname === '/' || parsed.pathname === '/en/') return '/en'
    const slug = parsed.pathname.split('/').filter(Boolean).at(-1) || ''
    if (productSlugs.has(slug)) return `/${locale}/products/${slug}`
    if (parsed.pathname.includes('/news/') && slug !== 'news') return `/${locale}/articles/${slug}`
    if (slug === 'products') return `/${locale}/products`
    if (slug === 'news') return `/${locale}/articles`
    if (['contact', 'send-drawing', 'request-documents'].includes(slug)) return `/${locale}/contact`
    if (parsed.pathname.includes('/applications')) return `/${locale}#applications`
    if (['testing-laboratory', 'factory-capability'].includes(slug)) return `/${locale}#capability`
    return `/${locale}/${slug === 'privacy-policy' ? 'privacy' : ['about', 'privacy', 'terms'].includes(slug) ? slug : 'contact'}`
  }
  const tree = (node: AnyNode): TreeNode | string | null => {
    if (node.type === 'text') return node.data.replaceAll('Upload drawing', 'Discuss your drawing').replaceAll('上传图纸', '图纸咨询')
    if (node.type !== 'tag') return null
    const element = node as Element
    if (['script', 'style'].includes(element.tagName)) return null
    const attrs: Record<string, string> = {}
    for (const [key, value] of Object.entries(element.attribs)) {
      if (key.startsWith('on') || key === 'style') continue
      attrs[key] = key === 'href' ? localLink(value) : value
    }
    return { tag: element.tagName, attrs, children: element.children.map(tree).filter(child => child !== null) }
  }
  content.home[locale] = {
    version: 1,
    header: tree(document('header')[0]) as TreeNode,
    footer: tree(document('footer')[0]) as TreeNode,
    blocks: document('main > section').toArray().map((section, index) => ({ id: document(section).attr('id') || `section-${index}`, type: document(section).hasClass('zc-hero') ? 'hero' : document(section).attr('id') === 'products' ? 'products' : 'editorial', tree: tree(section) as TreeNode })),
  } satisfies HomeData
  content.settings.seo[locale].title = document('title').text()
  content.settings.seo[locale].description = document('meta[name="description"]').attr('content') || ''
  content.settings.email ||= document('a[href^="mailto:"]').first().attr('href')?.replace('mailto:', '') || ''
  content.settings.phone ||= document('a[href^="tel:"]').first().attr('href')?.replace('tel:', '') || ''
  content.settings.whatsapp ||= document('a[href^="https://wa.me/"]').first().attr('href')?.replace('https://wa.me/', '') || ''
  content.settings.address[locale] = document('.zc-foot__contact li').last().text().trim().replace(/^(Office\s*&\s*Factory|办公与工厂|办公与厂址|办公室与工厂|工厂地址)\s*/, '')
  content.settings.copyright[locale] = document('.zc-foot__bar p').first().text().trim()
}
content.categories = content.products.map((product, index) => {
  const id = identifier(`category:${product.slug}`)
  product.categoryId = id
  return { id, slug: product.slug, parentId: null, name: product.title, kind: 'list', sort: index, showInNav: false }
})
for (const [slug, english, chinese] of [['about', 'About Zhongchen', '关于众晨'], ['privacy', 'Privacy notice', '隐私说明'], ['terms', 'Terms of use', '使用条款']]) {
  const page: Entry = { ...structuredClone(content.products[0]), id: identifier(slug), slug, title: { en: english, zh: chinese }, specifications: [], summary: { en: slug === 'about' ? 'Engineering plastics for industrial wear, sliding and impact applications.' : 'Publication pending: the site operator must review and approve this notice before launch.', zh: slug === 'about' ? '面向工业耐磨、滑动和抗冲击应用的工程塑料。' : '待发布：上线前需由网站运营主体审核并确认此说明。' }, body: { en: '', zh: '' } }
  page.categoryId = null
  for (const locale of ['en', 'zh'] as Locale[]) { page.body[locale] = `<p>${page.summary[locale]}</p>`; page.seo[locale] = { title: page.title[locale], description: page.summary[locale], keywords: '' } }
  content.pages.push(page)
}
await mkdir(path.join(root, 'packages/core/seed'), { recursive: true })
await writeFile(path.join(root, 'packages/core/seed/zhongchen.json'), JSON.stringify(content, null, 2) + '\n')
for (const [input, output] of [[path.join(source, 'homepage.css'), 'homepage.css'], [path.join(source, '../hero-banner/hero-banner.css'), 'hero.css'], [path.join(source, '../hero-banner/hero-banner.js'), 'hero.js'], [path.join(source, '../hero-banner/three.min.js'), 'three.min.js']]) {
  await writeFile(path.join(assets, output), await readFile(input))
}
const originalHero = await readFile(path.join(source, '../hero-banner/hero-banner.js'), 'utf8')
if (!originalHero.includes('(function () {') || !/\}\)\(\);\s*$/.test(originalHero)) throw new Error('Hero bootstrap changed; review the lifecycle adapter before importing')
const lifecycle = `
  var disposed = false;
  var pendingFrames = new Set();
  var activeObservers = new Set();
  var eventController = new AbortController();
  function requestAnimationFrame(callback) {
    var handle = window.requestAnimationFrame(function (time) {
      pendingFrames.delete(handle);
      if (!disposed) callback(time);
    });
    pendingFrames.add(handle);
    return handle;
  }
  function listen(target, name, callback, options) {
    target.addEventListener(name, callback, Object.assign({}, options || {}, { signal: eventController.signal }));
  }
`
const teardown = `
  return function disposeHero() {
    disposed = true;
    eventController.abort();
    pendingFrames.forEach(function (handle) { window.cancelAnimationFrame(handle); });
    activeObservers.forEach(function (observer) { observer.disconnect(); });
    var released = new Set();
    function release(resource) {
      if (resource && resource.dispose && !released.has(resource)) { released.add(resource); resource.dispose(); }
    }
    scene.traverse(function (object) {
      release(object.geometry);
      var materials = Array.isArray(object.material) ? object.material : [object.material];
      materials.forEach(function (material) {
        if (!material) return;
        Object.values(material).forEach(function (value) { if (value && value.isTexture) release(value); });
        release(material);
      });
    });
    renderer.renderLists.dispose();
    renderer.dispose();
    renderer.forceContextLoss();
    renderer.domElement.remove();
    if (debugEl) debugEl.remove();
    section.classList.remove('is-no-webgl');
  };
};
`
const adaptedHero = originalHero.replace('(function () {', 'window.mountZhongchenHero = function () {')
  .replace("'use strict';", "'use strict';" + lifecycle)
  .replace(/(renderer\.domElement|window|section)\.addEventListener\(/g, 'listen($1, ')
  .replace(/(observer|resizeObserver)\.observe\(section\);/g, '$& activeObservers.add($1);')
  .replace(/respectReducedMotion:\s*false/, 'respectReducedMotion: true')
  .replace(/\}\)\(\);\s*$/, teardown)
await writeFile(path.join(assets, 'hero-react.js'), adaptedHero)
await writeFile(path.join(assets, 'scene.html'), '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Zhongchen factory scene</title><link rel="stylesheet" href="hero.css"><style>body{margin:0}.zc-hero{min-height:100vh;height:100vh}</style></head><body><section class="zc-hero" id="zc-hero"><div class="zc-hero__stage" id="zc-hero-stage"></div></section><script src="three.min.js"></script><script src="hero.js"></script></body></html>')
console.log(`Imported ${content.products.length} products and ${content.articles.length} article excerpts. Source was not modified. Review claims, legal text and photographs before launch.`)
