import { headers } from 'next/headers'
import rawBundle from '../../../templates/.generated/enterprise-standard.json'
import type { TemplatePackage } from '../../../packages/template-kit/contracts'
import { resolvePage } from '../../../packages/template-kit/model'
import { TemplateView } from '../components/template-view'

export default async function NotFound() {
  const bundle = rawBundle as TemplatePackage
  const locale = (await headers()).get('x-template-locale') === 'en' ? 'en' : 'zh'
  const context = resolvePage(bundle, locale, [])!
  context.pageId = 'notFound'
  context.page = { title: context.copy.notFoundTitle, description: context.copy.notFoundDescription, kicker: '404' }
  return <TemplateView nodes={bundle.trees.notFound} context={context} settings={bundle.settings} />
}
