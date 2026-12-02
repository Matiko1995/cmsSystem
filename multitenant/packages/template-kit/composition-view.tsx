import { createElement, Fragment, type ReactNode } from 'react'
import type { TemplateNode } from './contracts'
import type { LayoutSlot } from './composition'

export function CompositionView({ nodes, slots }: { nodes: TemplateNode[]; slots: Record<LayoutSlot, ReactNode> }) {
  function render(node: TemplateNode, key: number): ReactNode {
    if (typeof node === 'string') return node
    const slot = node.attrs['data-cms-slot'] as LayoutSlot | undefined
    if (slot) return createElement(Fragment, { key }, slots[slot])
    const attributes: Record<string, unknown> = { key }
    for (const [name, value] of Object.entries(node.attrs)) {
      attributes[({ class: 'className', tabindex: 'tabIndex', datetime: 'dateTime' } as Record<string, string>)[name] ?? name] = value
    }
    return createElement(node.tag, attributes, ...node.children.map(render))
  }
  return createElement(Fragment, null, ...nodes.map(render))
}
