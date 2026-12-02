'use client'

import { useState, type FormEvent } from 'react'
import type { Locale } from '@cms/types'

export function InquiryForm({ locale, preview, theme = 'zhongchen', products = [], initialInterest = '' }: { locale: Locale; preview: boolean; theme?:string; products?:Array<{slug:string;title:string}>; initialInterest?:string }) {
  const [state, setState] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setState('')
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    try {
      const result = await fetch('/api/inquiries', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...values, locale }) })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error)
      setState(locale === 'en' ? 'Your inquiry has been received. Our team will contact you by email.' : '询盘已接收，我们会通过邮件与您联系。')
      form.reset()
    } catch (error) { setState(error instanceof Error ? error.message : 'Unable to submit') } finally { setBusy(false) }
  }
  return <form className={theme==='canghan'?'ch-inquiry':'zc-inquiry'} name="contact" data-netlify="true" onSubmit={submit}>
    <input type="hidden" name="form-name" value="contact" />
    <p className="zc-honeypot" aria-hidden="true"><label>Leave empty<input name="website" tabIndex={-1} autoComplete="off" /></label></p>
    <label>{locale === 'en' ? 'Your name' : '姓名'}<input name="name" required maxLength={100} autoComplete="name" /></label>
    <label>{locale === 'en' ? 'Business email' : '工作邮箱'}<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label>{locale === 'en' ? 'Company' : '公司'}<input name="company" maxLength={200} autoComplete="organization" /></label>
    {theme==='canghan' && <><label>Country / region<input name="country" maxLength={100} autoComplete="country-name" /></label><label>Product interest<select name="interest" defaultValue={products.some(product=>product.slug===initialInterest)?initialInterest:''}><option value="">Select a product…</option>{products.map(product=><option key={product.slug} value={product.slug}>{product.title}</option>)}<option value="other">Other / Not sure yet</option></select></label></>}
    <label>{theme==='canghan'?'Application and inspection requirements':locale === 'en' ? 'Application, dimensions and quantity' : '工况、尺寸及数量'}<textarea name="message" required minLength={10} maxLength={5000} rows={6} /></label>
    <label className={theme==='canghan'?'ch-consent':'zc-consent'}><input name="consent" type="checkbox" required value="yes" />{locale === 'en' ? 'I agree to be contacted about this inquiry.' : '我同意就本次询盘接收联系。'}</label>
    {preview && <p className="zc-form-note">{locale === 'en' ? 'Preview only: sending is disabled until Supabase and the domain are configured. Please do not enter confidential information.' : '预览模式不发送信息。连接 Supabase 并配置域名后启用，请勿输入机密信息。'}</p>}
    <button className={theme==='canghan'?'btn btn-primary':'zc-btn zc-btn--solid'} disabled={busy || preview}>{busy ? (locale === 'en' ? 'Sending…' : '提交中…') : (locale === 'en' ? 'Send inquiry →' : '发送询盘 →')}</button>
    <p role="status" aria-live="polite">{state}</p>
  </form>
}
