import type { ReactNode } from 'react'
import { headers } from 'next/headers'
import '../../../templates/enterprise-standard/assets/css/tokens.css'
import '../../../templates/enterprise-standard/assets/css/site.css'
import '../../../templates/enterprise-standard/assets/css/responsive.css'

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = (await headers()).get('x-template-locale') === 'en' ? 'en' : 'zh'
  return <html lang={locale}><body>{children}</body></html>
}
