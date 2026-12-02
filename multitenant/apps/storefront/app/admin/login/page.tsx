import { Login } from '@cms/ui/login'
import { previewMode, resolveTenant } from '@cms/tenant'
import '@cms/ui/admin.css'
import { themeConfig } from '@cms/themes'
export async function generateMetadata() { const tenant = await resolveTenant(); return { title: `${tenant.name} · 管理登录`, robots: { index: false, follow: false } } }
export default async function LoginPage() { const tenant = await resolveTenant(); return <Login brand={tenant.name} homeUrl={themeConfig(tenant.theme).home} preview={previewMode()} /> }
