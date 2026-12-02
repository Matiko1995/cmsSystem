import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import rawBundle from '../../../../templates/.generated/enterprise-standard.json'
import type { TemplatePackage } from '../../../../packages/template-kit/contracts'
import { resolvePage } from '../../../../packages/template-kit/model'
import { pageMetadata, serializeJsonLd, structuredData } from '../../../../packages/template-kit/seo'
import { TemplateView } from '../../components/template-view'
import { InquiryForm } from '../../components/interactions'

const bundle = rawBundle as TemplatePackage
type Props = { params: Promise<{ path?: string[] }>; searchParams: Promise<Record<string, string | string[] | undefined>> }
async function contextFor(props: Props) {
  const [params, search] = await Promise.all([props.params, props.searchParams])
  const [locale, ...segments] = params.path ?? []
  if (!locale) redirect('/zh')
  if (locale !== 'en' && locale !== 'zh') notFound()
  const context = resolvePage(bundle, locale, segments, search)
  if (!context) notFound()
  return context
}
export async function generateMetadata(props: Props): Promise<Metadata> { return pageMetadata(bundle, await contextFor(props)) }
export default async function Page(props: Props) {
  const context = await contextFor(props)
  return <><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(structuredData(bundle, context)) }} /><TemplateView nodes={bundle.trees[context.pageId]} context={context} settings={bundle.settings} inquiryForm={<InquiryForm copy={context.copy} locale={context.locale} />} /></>
}
