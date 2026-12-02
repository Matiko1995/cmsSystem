import type { Metadata } from 'next'
import type { SiteData, Tenant } from '@cms/types'

export function canghanMetadata(site: SiteData, tenant: Tenant, path: string[] = [], preview = false): Metadata {
  const entry = path.length===2 && (path[0]==='products' || path[0]==='articles') ? site[path[0]].find(item=>item.slug===path[1]) : path.length===1 ? site.pages.find(item=>item.slug===path[0]) : undefined
  const category = path[0]==='category' ? site.categories.find(item=>item.slug===path[1]) : undefined
  const labels: Record<string,string> = { products:'Machine Vision Products',articles:'Insights & Resources',contact:'Contact Us' }
  const title = entry?.seo.en.title || entry?.title.en || (category ? `${category.name.en} | ${site.settings.siteName}` : path.length ? `${labels[path[0]] || path[0]} | ${site.settings.siteName}` : site.settings.seo.en.title)
  const canonical = path.length ? `/${path.join('/')}` : '/'
  return { title, description:entry?.seo.en.description || entry?.summary.en || category?.description?.en || site.settings.seo.en.description, keywords:entry?.seo.en.keywords || site.settings.seo.en.keywords, metadataBase:new URL(tenant.origin), alternates:{canonical,languages:{en:canonical,'x-default':canonical}}, openGraph:{title,url:`${tenant.origin}${canonical}`,siteName:site.settings.siteName}, robots:preview?{index:false,follow:false}:undefined }
}
