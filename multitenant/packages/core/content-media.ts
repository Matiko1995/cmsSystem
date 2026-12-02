import { z } from 'zod'

export function checkContentBounds(input: unknown) {
  const pending = [{ value: input, depth: 0 }]
  let count = 0
  while (pending.length) {
    const current = pending.pop()!
    if (++count > 30000 || current.depth > 70) throw new Error('页面区块过大或层级过深')
    if (current.value && typeof current.value === 'object') {
      for (const value of Object.values(current.value)) pending.push({ value, depth: current.depth + 1 })
    }
  }
}

export function blockMediaIds(input: unknown): string[] {
  checkContentBounds(input)
  const ids = new Set<string>()
  const pending = [input]
  while (pending.length) {
    const value = pending.pop()
    if (!value || typeof value !== 'object') continue
    for (const [key, child] of Object.entries(value)) {
      if (key === 'data-media-id') ids.add(z.uuid().parse(child))
      else if (child && typeof child === 'object') pending.push(child)
    }
  }
  return [...ids].sort()
}

export function variantMediaIds(input: unknown): string[] {
  if (!Array.isArray(input)) return []
  return input.flatMap((variant) => {
    if (!variant || typeof variant !== 'object') return []
    const image = (variant as { image?: unknown }).image
    return typeof image === 'string' ? [z.uuid().parse(image)] : []
  })
}
