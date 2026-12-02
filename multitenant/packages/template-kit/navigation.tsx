'use client'

import { useEffect, useRef, useState } from 'react'

export function Navigation({ items, menu, closeMenu }: { items: { href: string; label: string; active: boolean }[]; menu: string; closeMenu: string }) {
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    function close(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        toggle.current?.focus()
      }
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [open])
  const links = items.map(item => <a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}>{item.label}</a>)
  return <><nav className="desktop-navigation" aria-label={menu}>{links}</nav><button ref={toggle} type="button" className="menu-toggle" aria-label={open ? closeMenu : menu} aria-expanded={open} aria-controls="mobile-navigation" onClick={() => setOpen(!open)}><span aria-hidden="true">{open ? '×' : '☰'}</span></button><nav id="mobile-navigation" className="mobile-navigation" aria-label={menu} hidden={!open}>{links}</nav></>
}
