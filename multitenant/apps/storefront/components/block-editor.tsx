'use client'

import { useState } from 'react'
import type { HomeBlock, Media, TreeNode } from '@cms/types'

export function BlockEditor({ blocks, media, onChange }: { blocks: HomeBlock[]; media: Media[]; onChange: (blocks: HomeBlock[]) => void }) {
  const [selected, setSelected] = useState(0)
  const block = blocks[selected]
  const texts: Array<{ path: number[]; text: string }> = []
  const images: Array<{ path: number[]; id: string; alt: string }> = []
  function collect(node: TreeNode, path: number[]) {
    if (node.attrs['data-component'] || node.attrs.class?.split(' ').some(name => ['zc-products', 'zc-resources'].includes(name))) return
    if (/^(mailto:|tel:|https:\/\/wa\.me\/)/.test(node.attrs.href || '')) return
    if (node.attrs['data-media-id']) images.push({ path, id: node.attrs['data-media-id'], alt: node.attrs.alt || '' })
    node.children.forEach((child, index) => {
      if (typeof child === 'string') { if (child.trim()) texts.push({ path: [...path, index], text: child }) }
      else collect(child, [...path, index])
    })
  }
  if (block) collect(block.tree, [])
  function change(path: number[], action: (node: TreeNode) => void) {
    const next = structuredClone(blocks)
    let node = next[selected].tree
    for (const index of path) node = node.children[index] as TreeNode
    action(node)
    onChange(next)
  }
  return <fieldset><legend>主题区块编辑</legend><p>区块内容直接用于前台。可见标题和正文在这里编辑；内容名称与摘要用于列表和 SEO。邮箱、电话及 WhatsApp 请在系统设置维护。布局由主题控制，不接受脚本或任意 HTML。</p><label>区块<select value={selected} onChange={event => setSelected(Number(event.target.value))}>{blocks.map((item, index) => <option key={item.id} value={index}>{item.id}</option>)}</select></label>
    {images.map(image => <div className="cms-form-grid" key={`image-${image.path.join('.')}`}><label>区块图片<select value={image.id} onChange={event => change(image.path, node => { node.attrs['data-media-id'] = event.target.value })}>{media.filter(asset => asset.visibility === 'public' && asset.mimeType.startsWith('image/')).map(asset => <option key={asset.id} value={asset.id}>{asset.filename}</option>)}</select><img src={`/api/media/${image.id}`} alt={image.alt} width={160} height={110} style={{ objectFit: 'contain' }} /></label><label>图片说明<input value={image.alt} onChange={event => change(image.path, node => { node.attrs.alt = event.target.value })} /></label></div>)}
    {texts.map((field, index) => <label key={field.path.join('.')}>文案 {index + 1}<textarea rows={field.text.length > 100 ? 3 : 1} value={field.text} onChange={event => change(field.path.slice(0, -1), node => { node.children[field.path.at(-1)!] = event.target.value })} /></label>)}
    {!block && <p>当前语言没有主题区块。</p>}
  </fieldset>
}
