'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

export function Navigation({ items, menu, closeMenu }: { items: { href: string; label: string; active: boolean }[]; menu: string; closeMenu: string }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: KeyboardEvent) { if (event.key === 'Escape') { setOpen(false); toggle.current?.focus() } }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  const links = items.map(item => <a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}>{item.label}</a>)
  return <><nav className="desktop-navigation" aria-label={menu}>{links}</nav><button ref={toggle} type="button" className="menu-toggle" aria-label={open ? closeMenu : menu} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}><span aria-hidden="true">{open ? '×' : '☰'}</span></button><nav id="mobile-navigation" className="mobile-navigation" aria-label={menu} hidden={!open}>{links}</nav></>
}

export function InquiryForm({ copy, locale }: { copy: Record<string, string>; locale: string }) {
  const [status, setStatus] = useState<'idle' | 'error' | 'valid'>('idle')
  const [ready, setReady] = useState(false)
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(() => setReady(true), [])
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const required = ['name', 'email', 'interest', 'message']
    const valid = form.checkValidity() && required.every(key => typeof data.get(key) === 'string' && String(data.get(key)).trim().length > 0)
    setStatus(valid ? 'valid' : 'error')
    if (!valid) form.querySelector<HTMLElement>(':invalid')?.focus()
    else setTimeout(() => feedback.current?.focus(), 0)
  }
  return <form className="inquiry-form" onSubmit={submit} noValidate onChange={() => setStatus('idle')}>
    <fieldset className="inquiry-fields" disabled={!ready}>
    <div className="form-row"><label htmlFor="inquiry-name">{copy.nameLabel} <span aria-hidden="true">*</span><input id="inquiry-name" name="name" required maxLength={100} autoComplete="name" /></label><label htmlFor="inquiry-company">{copy.companyLabel}<input id="inquiry-company" name="company" maxLength={150} autoComplete="organization" /></label></div>
    <label htmlFor="inquiry-email">{copy.emailLabel} <span aria-hidden="true">*</span><input id="inquiry-email" name="email" type="email" required maxLength={254} autoComplete="email" /></label>
    <label htmlFor="inquiry-interest">{copy.interestLabel} <span aria-hidden="true">*</span><select id="inquiry-interest" name="interest" defaultValue="" required><option value="" disabled>{copy.chooseInterest}</option><option value="products">{copy.interestProduct}</option><option value="solutions">{copy.interestSolution}</option><option value="other">{copy.interestOther}</option></select></label>
    <label htmlFor="inquiry-message">{copy.messageLabel} <span aria-hidden="true">*</span><textarea id="inquiry-message" name="message" required minLength={5} maxLength={3000} rows={5} placeholder={copy.messagePlaceholder} /></label>
    <label className="checkbox-label" htmlFor="inquiry-consent"><input id="inquiry-consent" name="consent" type="checkbox" required /><span>{copy.consentLabel}</span></label>
    <button className="button button--full" type="submit">{copy.submit}<span aria-hidden="true">↗</span></button>
    </fieldset>
    <p className={`form-feedback ${status === 'error' ? 'form-feedback--error' : ''}`} ref={feedback} tabIndex={-1} role="status" aria-live="polite">{status === 'valid' ? copy.formSuccess : status === 'error' ? copy.formError : locale === 'zh' ? '* 为必填项。数据仅停留在当前页面。' : '* Required. Data stays on this page only.'}</p>
    <noscript>{locale === 'zh' ? '演示表单需要 JavaScript；不会发送数据。' : 'This demonstration needs JavaScript and sends no data.'}</noscript>
  </form>
}
