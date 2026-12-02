import type { HomeBlock } from './types'

export function splitHomeBlocks(blocks: HomeBlock[]) {
  const firstContent = blocks.findIndex(block => block.type !== 'hero')
  const boundary = firstContent === -1 ? blocks.length : firstContent
  return { banner: blocks.slice(0, boundary), context: blocks.slice(boundary) }
}
