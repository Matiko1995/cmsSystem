'use client'

import { useEffect, useRef, useState } from 'react'
import type { AdminProps } from '@cms/ui/element-admin/shared'
import 'element-plus/dist/index.css'
import '@cms/ui/element-admin/admin.css'

export function Admin(props: AdminProps) {
  const target = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let cancelled = false
    let unmount: (() => void) | undefined
    import('@cms/ui/element-admin/app').then(module => {
      if (cancelled || !target.current) return
      unmount = module.mountAdmin(target.current, props)
      setReady(true)
    }).catch(() => { if (!cancelled) setError('管理界面加载失败，请检查网络后重试。') })
    return () => { cancelled = true; unmount?.() }
  }, [props.initial, props.preview, props.theme])
  return <><div ref={target} />{!ready && <main className="ep-loading" role="status"><strong>{props.initial.settings.siteName} · 内容管理</strong><p>{error || '正在载入管理工作台…'}</p>{error && <button onClick={() => window.location.reload()}>重新加载</button>}<noscript>管理后台需要启用 JavaScript。</noscript></main>}</>
}
