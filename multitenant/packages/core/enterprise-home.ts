import type { HomeBlock, HomeData } from './types'

export const enterpriseHomeFields = {
  homeKicker: '首页眉题', homeTitle: '首页主标题', homeAccent: '主标题强调文字',
  homeDescription: '首页介绍', heroNote: '首屏补充说明', exploreProducts: '产品按钮文字',
  homeProductsTitle: '产品区块标题', productsKicker: '产品区块眉题',
  homeNewsTitle: '文章区块标题', newsKicker: '文章区块眉题',
  materialRail: '材料栏标题', customParts: '定制说明',
  projectTitle: '询盘区块标题', projectDescription: '询盘区块介绍', startProject: '询盘按钮文字',
} as const
export type EnterpriseHomeKey = keyof typeof enterpriseHomeFields
const blockId = 'enterprise-home-copy'

export function enterpriseHomeCopy(home: HomeData): Partial<Record<EnterpriseHomeKey, string>> {
  const result: Partial<Record<EnterpriseHomeKey, string>> = {}
  const block = home.blocks.find(item => item.id === blockId)
  for (const node of block?.tree.children || []) {
    if (typeof node === 'string') continue
    const key = node.attrs['data-copy-key']
    if (!Object.hasOwn(enterpriseHomeFields, key)) continue
    const text = node.children.filter((child): child is string => typeof child === 'string').join('').trim()
    if (text) result[key as EnterpriseHomeKey] = text
  }
  return result
}

export function setEnterpriseHomeCopy(home: HomeData, key: EnterpriseHomeKey, value: string) {
  let block = home.blocks.find(item => item.id === blockId)
  if (!block) {
    block = { id: blockId, type: 'editorial', tree: { tag: 'div', attrs: { 'data-enterprise-copy': 'true' }, children: [] } } satisfies HomeBlock
    home.blocks.push(block)
  }
  const node = block.tree.children.find(item => typeof item !== 'string' && item.attrs['data-copy-key'] === key)
  if (node && typeof node !== 'string') node.children = [value]
  else block.tree.children.push({ tag: 'p', attrs: { 'data-copy-key': key }, children: [value] })
}
