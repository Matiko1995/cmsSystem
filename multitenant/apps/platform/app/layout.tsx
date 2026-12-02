import type { ReactNode } from 'react'
import '@cms/ui/admin.css'
import './platform.css'
export const metadata = { title: '货源平台 · 管理工作台', robots: { index: false, follow: false } }
export default function Layout({ children }: { children: ReactNode }) { return <html lang="zh-CN"><body>{children}</body></html> }
