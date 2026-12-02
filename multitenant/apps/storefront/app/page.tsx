import { redirect } from 'next/navigation'
import { resolveTenant } from '@cms/tenant'
import { getSite } from '@cms/repository'
import { CanghanSite, CanghanStructuredData } from '@/components/canghan'
import { canghanMetadata } from '@/components/canghan-metadata'
import { previewMode } from '@cms/tenant'
export const dynamic = 'force-dynamic'
export async function generateMetadata() { const tenant = await resolveTenant(); return tenant.theme === 'canghan' ? canghanMetadata(await getSite(tenant), tenant, [], previewMode()) : {} }
export default async function Index() { const tenant = await resolveTenant(); if (tenant.theme === 'canghan') { const site = await getSite(tenant); return <><CanghanStructuredData site={site} tenant={tenant} path={[]} /><CanghanSite site={site} preview={previewMode()} /></> }; redirect('/en') }
