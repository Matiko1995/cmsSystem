import { createElement, type ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { cleanHtml } from '@cms/sanitize'
import type { Category, Entry, SiteData, TreeNode } from '@cms/types'
import { canghanInterest } from '@cms/themes'
import { CanghanNavigation } from './canghan-navigation'
import { InquiryForm } from './inquiry-form'

const tags = new Set(['section','div','span','p','a','h1','h2','h3','h4','ul','ol','li','strong','em','br','small','table','thead','tbody','tr','th','td','caption','sup','sub','b','article','img','figure','figcaption','dl','dt','dd','details','summary','svg','path','rect','circle','line','polyline','nav'])
const attributes: Record<string,string> = { class:'className',id:'id',title:'title',role:'role',scope:'scope',colspan:'colSpan',viewBox:'viewBox',viewbox:'viewBox',d:'d',fill:'fill',stroke:'stroke','stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin',x:'x',y:'y',x1:'x1',y1:'y1',x2:'x2',y2:'y2',width:'width',height:'height',rx:'rx',cx:'cx',cy:'cy',r:'r',points:'points' }
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i
const hrefAllowed = (value: string) => /^(\/(?!\/)|#|https:\/\/|mailto:|tel:)/i.test(value) && !/[\u0000-\u0020\\]/.test(value)
function Image({ id, alt, eager = false, className }: { id: string | null; alt: string; eager?: boolean; className?: string }) {
  if (!id || !uuid.test(id)) return <div className="ch-no-image">Product photo pending</div>
  const source = `/api/media/${id}`
  const cdn = process.env.NETLIFY === 'true'
  const imageUrl = (width: number) => `/.netlify/images?url=${encodeURIComponent(source)}&w=${width}&fit=contain`
  return <img className={className} src={cdn ? imageUrl(960) : source} srcSet={cdn ? [320,640,960,1440].map(width=>`${imageUrl(width)} ${width}w`).join(', ') : undefined} sizes="(max-width: 720px) 100vw, (max-width: 1024px) 50vw, 33vw" alt={alt} loading={eager ? 'eager' : 'lazy'} />
}
export function CanghanTree({ node, site, eager = false }: { node: TreeNode | string; site: SiteData; eager?: boolean }): ReactNode {
  if (typeof node === 'string') return node
  if (!tags.has(node.tag)) return null
  if (node.attrs['data-component'] === 'categories') return <div className="cat-grid">{site.categories.filter(category => site.products.some(product => product.categoryId === category.id)).map(category => {
    const product = site.products.find(item=>item.categoryId===category.id)!
    return <a className="cat-card" href={`/products#${category.slug}`} key={category.id}><div className="thumb"><Image id={product.cover} alt={category.name.en} /></div><div className="body"><span className="tag">{category.slug === '3d' ? '3D & Laser' : category.slug}</span><h3>{category.name.en}</h3><p>{category.description?.en || product.summary.en}</p><span className="more">View line →</span></div></a>
  })}</div>
  const attrs: Record<string,string> = {}
  for (const [key,value] of Object.entries(node.attrs)) {
    if (attributes[key] && !/url\s*\(/i.test(value)) attrs[attributes[key]] = value
    else if (/^aria-[a-z-]+$/.test(key)) attrs[key] = value
    else if (key === 'href' && hrefAllowed(value)) attrs.href = value
  }
  if (node.tag === 'img') return <Image id={node.attrs['data-media-id']} alt={node.attrs.alt || ''} eager={eager} className={attrs.className} />
  if (node.tag === 'br') return <br />
  if (attrs.href?.startsWith('mailto:')) return site.settings.email ? <a {...attrs} href={`mailto:${site.settings.email}`}>{site.settings.email}</a> : null
  if (attrs.href?.startsWith('https://wa.me/')) return site.settings.whatsapp ? <a {...attrs} href={`https://wa.me/${site.settings.whatsapp.replace(/\D/g,'')}`}>WhatsApp: {site.settings.whatsapp}</a> : null
  const children = ['table','thead','tbody','tr'].includes(node.tag) ? node.children.filter(child => typeof child !== 'string' || child.trim()) : node.children
  return createElement(node.tag, attrs, children.map((child,index)=><CanghanTree key={index} node={child} site={site} eager={eager} />))
}
function CategoryLinks({ categories, parent = null, seen = new Set<string>() }: { categories: Category[]; parent?: string | null; seen?: Set<string> }) {
  return <ul>{categories.filter(category=>category.parentId===parent&&category.showInNav&&!seen.has(category.id)).map(category=><li key={category.id}><a href={category.kind === 'page' ? `/${category.slug}` : `/category/${category.slug}`}>{category.name.en}</a><CategoryLinks categories={categories} parent={category.id} seen={new Set([...seen,category.id])} /></li>)}</ul>
}
function ProductCard({ product }: { product: Entry }) {
  const specification = (name:string) => product.specifications.find(item=>item.label.en===name)?.value.en
  return <article className="prod-card"><a className="thumb" href={`/products/${product.slug}`}><Image id={product.cover} alt={product.title.en} />{specification('Brand') && <span className="brand-tag">{specification('Brand')}</span>}</a><div className="body"><span className="model">{specification('Model / series')}</span><h3><a href={`/products/${product.slug}`}>{product.title.en}</a></h3><p className="desc">{product.summary.en}</p><div className="meta"><span className="price">{specification('Reference price') || 'Request a quote'}</span><a className="link" href={`/contact?product=${encodeURIComponent(product.slug)}`}>Inquire ↗</a></div><a className="ch-details-link" href={`/products/${product.slug}`}>View details →</a></div></article>
}
function ArticleList({ entries, hideEmpty = false }: { entries: Entry[]; hideEmpty?: boolean }) {
  if (!entries.length) return hideEmpty ? null : <p>No published articles yet.</p>
  return <div className="ch-article-list">{entries.map(entry => <article key={entry.id}><a href={`/articles/${entry.slug}`}><h2>{entry.title.en}</h2></a><p>{entry.summary.en}</p></article>)}</div>
}
function VariantList({ entry }: { entry: Entry }) {
  if (!entry.variants?.length) return null
  return <section className="ch-variants"><h2>Available models</h2><div className="ch-variant-grid">{(entry.variants || []).map((variant, index) => <article className="ch-variant" key={variant.id || index}>{variant.image ? <Image id={variant.image} alt={variant.label.en || variant.modelNumber} /> : null}<div><h3>{variant.modelNumber}</h3>{variant.label.en && <p>{variant.label.en}</p>}{variant.specifications.length > 0 && <dl className="ch-specs">{variant.specifications.map((spec, specIndex) => <div key={specIndex}><dt>{spec.label.en}</dt><dd>{spec.value.en}</dd></div>)}</dl>}</div></article>)}</div></section>
}
export function CanghanStructuredData({ site, tenant, path }: { site: SiteData; tenant: { origin: string }; path: string[] }) {
  const entry = path.length === 2 && (path[0] === 'products' || path[0] === 'articles') ? site[path[0]].find(item => item.slug === path[1]) : path.length === 1 ? site.pages.find(item => item.slug === path[0]) : undefined
  const url = `${tenant.origin}${path.length ? `/${path.join('/')}` : '/'}`
  const data = entry?.status === 'published' && path[0] === 'products'
    ? { '@context': 'https://schema.org', '@type': 'Product', name: entry.title.en, description: entry.summary.en, url, brand: { '@type': 'Brand', name: site.settings.siteName }, image: entry.cover ? `${tenant.origin}/api/media/${entry.cover}` : undefined }
    : entry?.status === 'published' && path[0] === 'articles'
      ? { '@context': 'https://schema.org', '@type': 'Article', headline: entry.title.en, description: entry.summary.en, url, datePublished: entry.publishedAt || undefined, dateModified: entry.updatedAt, author: { '@type': 'Organization', name: site.settings.siteName } }
      : { '@context': 'https://schema.org', '@type': path.length ? 'WebPage' : 'WebSite', name: entry?.title.en || site.settings.siteName, description: entry?.summary.en || site.settings.seo.en.description, url }
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c').replace(/>/g, '\\u003e') }} />
}
function PageHero({ title, eyebrow, description }: { title:string; eyebrow:string; description?:string }) {
  return <section className="page-hero"><div className="container"><span className="kicker">{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div></section>
}
export function CanghanSite({ site, path = [], preview, interest = '' }: { site:SiteData; path?:string[]; preview:boolean; interest?:string }) {
  let content: ReactNode
  const active = path.length ? `/${path[0]}` : '/'
  if (!path.length) content = site.home.en.blocks.map((block,index)=><CanghanTree key={block.id} node={block.tree} site={site} eager={index===0} />)
  else if (path.length===1 && path[0]==='articles') content = <><PageHero title="Insights & Resources" eyebrow="Knowledge centre" /><section className="section"><div className="container"><ArticleList entries={site.articles} /></div></section></>
  else if (path.length===1 && path[0]==='products') content = <><PageHero title="Machine Vision Products" eyebrow="Product portfolio" description="Industrial cameras, code readers, 3D measurement, optical lenses and custom inspection solutions." /><section className="section"><div className="container"><nav className="ch-category-index" aria-label="Product families">{site.categories.map(category=><a key={category.id} href={`#${category.slug}`}>{category.name.en}</a>)}</nav>{site.categories.map(category=>{
    const products = site.products.filter(product=>product.categoryId===category.id)
    if (!products.length) return null
    return <section className="product-line" id={category.slug} key={category.id}><div className="product-line-head"><div><h2>{category.name.en}</h2><p>{category.description?.en}</p></div><a className="btn btn-primary" href={`/contact?product=${encodeURIComponent(products[0].slug)}`}>Discuss your application ↗</a></div><div className="prod-grid">{products.map(product=><ProductCard key={product.id} product={product} />)}</div></section>
  })}{site.products.some(product=>!product.categoryId || !site.categories.some(category=>category.id===product.categoryId)) && <section className="product-line"><h2>Other products</h2><div className="prod-grid">{site.products.filter(product=>!site.categories.some(category=>category.id===product.categoryId)).map(product=><ProductCard key={product.id} product={product} />)}</div></section>}<p className="ch-note">Reference prices reproduced from the supplied source. Configuration, price and availability are subject to quotation.</p></div></section></>
  else if (path.length===1 && path[0]==='contact') content = <><PageHero title="Let’s Talk About Your Vision System" eyebrow="Contact our team" description="Tell us what you need to inspect or measure. We will help you find the right configuration." /><section className="section"><div className="container contact-grid"><div className="contact-info"><h2>How Can We Help?</h2><p>Share your application, part size, line speed and accuracy requirements.</p><dl className="ch-contact-list"><dt>Company</dt><dd>{site.settings.siteName} · {site.settings.tagline.en}</dd><dt>Email</dt><dd><a href={`mailto:${site.settings.email}`}>{site.settings.email}</a></dd><dt>WhatsApp</dt><dd><a href={`https://wa.me/${site.settings.whatsapp.replace(/\D/g,'')}`}>{site.settings.whatsapp}</a></dd><dt>Location</dt><dd>{site.settings.address.en}</dd></dl><p className="ch-note">For confidential drawings, ask our team for a secure transfer channel first.</p></div><div className="contact-form"><h2>Send an Inquiry</h2><InquiryForm locale="en" preview={preview} theme="canghan" products={site.products.map(product=>({slug:product.slug,title:product.title.en}))} initialInterest={canghanInterest(interest)} /></div></div></section></>
  else if (path.length===2 && path[0]==='category') {
    const category = site.categories.find(item=>item.slug===path[1])
    if (!category) notFound()
    const ids = new Set([category.id])
    for (let count=0;count<site.categories.length;count++) for (const candidate of site.categories) if (candidate.parentId&&ids.has(candidate.parentId)) ids.add(candidate.id)
    content = <><PageHero title={category.name.en} eyebrow="Product family" description={category.description?.en} /><section className="section"><div className="container prod-grid">{site.products.filter(product=>product.categoryId&&ids.has(product.categoryId)).map(product=><ProductCard product={product} key={product.id} />)}</div><div className="container"><ArticleList entries={site.articles.filter(article=>article.categoryId&&ids.has(article.categoryId))} hideEmpty /></div></section></>
  } else {
    const kind = path.length===2 && (path[0]==='products' || path[0]==='articles') ? path[0] : path.length===1 ? 'pages' : null
    if (!kind) notFound()
    const entry = site[kind].find(item=>item.slug===path.at(-1))
    if (!entry) notFound()
    if (entry.blocks?.en.length && kind==='pages') content = entry.blocks.en.map(block=><CanghanTree key={block.id} node={block.tree} site={site} />)
    else {
      const siblings = site[kind]
      const index = siblings.findIndex(item=>item.id===entry.id)
      const related = kind!=='pages' ? siblings.filter(item=>item.id!==entry.id&&item.categoryId===entry.categoryId).slice(0,3) : []
      content = <><PageHero title={entry.title.en} eyebrow={kind==='products' ? 'Product / solution' : site.settings.siteName} description={entry.summary.en} /><section className="section"><div className="container"><nav className="ch-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> / {kind==='products' && <><a href="/products">Products</a> / </>}{entry.title.en}</nav><div className={kind==='products' ? 'ch-detail-grid' : 'ch-prose'}>{kind==='products' && <div className="ch-detail-image"><Image id={entry.cover} alt={entry.title.en} eager /></div>}<div>{entry.publishedAt && <time dateTime={entry.publishedAt}>{new Intl.DateTimeFormat('en',{dateStyle:'long',timeZone:'UTC'}).format(new Date(entry.publishedAt))}</time>}<div className="ch-prose" dangerouslySetInnerHTML={{__html:cleanHtml(entry.body.en)}} /><dl className="ch-specs">{entry.specifications.map((spec,index)=><div key={index}><dt>{spec.label.en}</dt><dd>{spec.value.en}</dd></div>)}</dl>{kind==='products' && <><VariantList entry={entry} /><p className="ch-note">Specifications and reference prices come from the supplied catalogue. Confirm the configuration and quotation with our team.</p><a className="btn btn-primary" href={`/contact?product=${encodeURIComponent(entry.slug)}`}>Request this configuration ↗</a></>}</div></div><nav className="ch-adjacent">{siblings[index-1] && <a href={`${kind==='pages'?'':`/${kind}`}/${siblings[index-1].slug}`}>← {siblings[index-1].title.en}</a>}{siblings[index+1] && <a href={`${kind==='pages'?'':`/${kind}`}/${siblings[index+1].slug}`}>{siblings[index+1].title.en} →</a>}</nav></div></section>{!!related.length && <section className="section section-light-alt"><div className="container"><div className="sec-head"><span className="kicker">Explore the range</span><h2>{kind==='products' ? 'Related products' : 'Related articles'}</h2></div>{kind==='products' ? <div className="prod-grid">{related.map(product=><ProductCard product={product} key={product.id} />)}</div> : <ArticleList entries={related} />}</div></section>}</>
    }
  }
  return <div data-canghan className={preview ? 'ch-site ch-preview-mode' : 'ch-site'}><a className="ch-skip" href="#main-content">Skip to content</a>{preview && <div className="ch-preview">CANGHAN · Read-only CMS migration preview. Content and prices await owner review. <a href="/admin">Open CMS ↗</a></div>}<header className="site-header"><div className="container"><a href="/" className="brand">{site.settings.logo ? <img className="ch-logo" src={`/api/media/${site.settings.logo}`} alt={site.settings.siteName} /> : <span className="brand-mark">{site.settings.siteName.charAt(0)}</span>}<span className="brand-name">{site.settings.siteName}<small>{site.settings.tagline.en}</small></span></a><CanghanNavigation active={active} articles={site.articles.length > 0} /></div></header><main id="main-content">{content}</main><footer className="site-footer"><div className="container"><div className="top"><div><a className="brand" href="/"><span className="brand-mark">{site.settings.siteName.charAt(0)}</span><span className="brand-name">{site.settings.siteName}<small>{site.settings.tagline.en}</small></span></a><p className="about-txt">Machine vision, code reading, laser measurement and inspection solutions.</p></div><div><h4>Company</h4><ul><li><a href="/about">About Us</a></li><li><a href="/about#lab">Optical Laboratory</a></li><li><a href="/contact">Contact</a></li>{site.pages.filter(page=>page.slug!=='about').map(page=><li key={page.id}><a href={`/${page.slug}`}>{page.title.en}</a></li>)}</ul></div><div><h4>Products</h4><CategoryLinks categories={site.categories} /></div><div><h4>Get in Touch</h4><ul className="footer-contact"><li>{site.settings.address.en}</li><li><a href={`mailto:${site.settings.email}`}>{site.settings.email}</a></li><li><a href={`https://wa.me/${site.settings.whatsapp.replace(/\D/g,'')}`}>WhatsApp: {site.settings.whatsapp}</a></li>{site.settings.phone && <li><a href={`tel:${site.settings.phone}`}>{site.settings.phone}</a></li>}</ul></div></div><div className="bottom"><span>{site.settings.copyright.en}</span><span>{site.settings.icp} <a href="/sitemap.xml">Sitemap</a></span></div></div></footer></div>
}
