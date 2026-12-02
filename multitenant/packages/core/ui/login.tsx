'use client'

import { useState, type FormEvent } from 'react'

export function Login({ platform = false, preview = false, brand = '众晨', homeUrl = '/en' }: { platform?: boolean; preview?: boolean; brand?: string; homeUrl?: string }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    const data = new FormData(event.currentTarget)
    try {
      const response = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: data.get('email'), password: data.get('password') }) })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error)
      window.location.assign('/admin')
    } catch (failure) { setError(failure instanceof Error ? failure.message : '登录失败') } finally { setBusy(false) }
  }
  return <main className="cms-login"><p className="cms-eyebrow">{platform ? 'PLATFORM / PRIVATE ACCESS' : `${brand} / CONTENT STUDIO`}</p><h1>{platform ? '平台管理登录' : `${brand}内容管理`}</h1><p>使用已分配权限的 Supabase 管理员账号登录。</p>{preview && <div className="cms-notice">当前是只读预览，尚未连接云端账号。<a href="/admin">查看后台界面 →</a></div>}<form method="post" action="/api/auth/login" onSubmit={submit}><label>工作邮箱<input type="email" name="email" required autoComplete="username" /></label><label>密码<input type="password" name="password" required minLength={8} autoComplete="current-password" /></label><button className="cms-primary" disabled={busy || preview}>{busy ? '登录中…' : '登录工作台 →'}</button><p role="alert">{error}</p></form><a href={platform ? '/' : homeUrl}>返回站点</a></main>
}
