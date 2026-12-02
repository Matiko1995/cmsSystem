'use client'

import { useEffect, useState } from 'react'

declare global { interface Window { mountZhongchenHero?: () => (() => void) | undefined } }
const scripts = new Map<string, Promise<void>>()
function loadScript(source: string) {
  if (!scripts.has(source)) scripts.set(source, new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = source
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => { scripts.delete(source); script.remove(); reject(new Error('Animation resource unavailable')) }
    document.head.appendChild(script)
  }))
  return scripts.get(source)!
}

export function HeroScene() {
  const [enabled, setEnabled] = useState(false)
  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setEnabled(!media.matches)
    update()
    media.addEventListener('change', update)
    return () => media.removeEventListener('change', update)
  }, [])
  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    let cleanup: (() => void) | undefined
    async function mount() {
      try {
        await loadScript('/themes/zhongchen/three.min.js')
        await loadScript('/themes/zhongchen/hero-react.js')
        if (!cancelled) cleanup = window.mountZhongchenHero?.()
      } catch {}
    }
    void mount()
    return () => { cancelled = true; cleanup?.() }
  }, [enabled])
  return <div className="zc-static-scene" aria-hidden="true" />
}
