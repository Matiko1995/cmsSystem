'use client'

import { useRef, useState } from 'react'

export function CanghanNavigation({ active, articles = false }: { active: string; articles?: boolean }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  function close() { setOpen(false); toggle.current?.focus() }
  return <><nav id="canghan-navigation" className={`main-nav${open ? ' open' : ''}`} aria-label="Main navigation" onKeyDown={event => { if (event.key === 'Escape') close() }}>
    {[['/', 'Home'], ['/products', 'Products'], ['/about', 'About Us'], ['/contact', 'Contact']].map(([href, label]) => <a key={href} className={active === href ? 'active' : undefined} aria-current={active === href ? 'page' : undefined} href={href} onClick={() => setOpen(false)}>{label}</a>)}
    {articles && <a href="/articles" aria-current={active === '/articles' ? 'page' : undefined} onClick={() => setOpen(false)}>Insights</a>}
    <a href="/contact" className="btn btn-primary nav-cta">Get a Quote</a>
  </nav><button ref={toggle} type="button" className="nav-toggle" aria-controls="canghan-navigation" aria-expanded={open} aria-label={open ? 'Close navigation' : 'Open navigation'} onKeyDown={event => { if (event.key === 'Escape') close() }} onClick={() => setOpen(!open)}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d={open ? 'M5 5l14 14M5 19L19 5' : 'M3 6h18M3 12h18M3 18h18'} /></svg></button></>
}
