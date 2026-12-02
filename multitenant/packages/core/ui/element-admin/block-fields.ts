import { defineComponent, h as view, ref, type PropType } from 'vue'
import { ElAlert, ElEmpty } from 'element-plus'
import type { HomeBlock, Media, TreeNode } from '../../types'
import { clone, field, input, select } from './shared'

export const BlockFields = defineComponent({
  props: { blocks: { type: Array as PropType<HomeBlock[]>, required: true }, media: { type: Array as PropType<Media[]>, required: true }, onChange: { type: Function as PropType<(blocks: HomeBlock[]) => void>, required: true } },
  setup(props) {
    const selected = ref(0)
    function change(path: number[], action: (node: TreeNode) => void) {
      const blocks = clone(props.blocks)
      let node = blocks[selected.value].tree
      for (const index of path) node = node.children[index] as TreeNode
      action(node)
      props.onChange(blocks)
    }
    return () => {
      const block = props.blocks[selected.value]
      const texts: Array<{ path: number[]; text: string }> = []
      const images: Array<{ path: number[]; id: string; alt: string }> = []
      function collect(node: TreeNode, path: number[]) {
        if (node.attrs['data-component'] || node.attrs.class?.split(' ').some(name => ['zc-products', 'zc-resources'].includes(name))) return
        if (/^(mailto:|tel:|https:\/\/wa\.me\/)/.test(node.attrs.href || '')) return
        if (node.attrs['data-media-id']) images.push({ path, id: node.attrs['data-media-id'], alt: node.attrs.alt || '' })
        node.children.forEach((child, index) => { if (typeof child === 'string') { if (child.trim()) texts.push({ path: [...path, index], text: child }) } else collect(child, [...path, index]) })
      }
      if (block) collect(block.tree, [])
      return view('div', { class: 'ep-block-fields' }, [
        view(ElAlert, { title: '这是迁移后的主题版式，使用区块编辑保留布局。联系方式请在系统设置修改。', type: 'info', closable: false }),
        field('编辑区块', select(selected.value, value => { selected.value = Number(value) }, '编辑区块', props.blocks.map((item, index) => ({ label: item.id, value: index })))),
        ...images.map(image => view('div', { class: 'ep-grid-two', key: image.path.join('.') }, [field('区块图片', [view('img', { src: `/api/media/${image.id}`, alt: image.alt, class: 'ep-cover-preview' }), select(image.id, value => change(image.path, node => { node.attrs['data-media-id'] = String(value) }), '区块图片', props.media.filter(asset => asset.visibility === 'public' && asset.mimeType.startsWith('image/')).map(asset => ({ value: asset.id, label: asset.filename })))]), field('图片说明', input(image.alt, value => change(image.path, node => { node.attrs.alt = value }), '图片说明'))])),
        ...texts.map((item, index) => field(`区块文案 ${index + 1}`, input(item.text, value => change(item.path.slice(0, -1), node => { node.children[item.path.at(-1)!] = value }), `区块文案 ${index + 1}`, { type: 'textarea', autosize: { minRows: 2, maxRows: 8 } }))),
        !block && view(ElEmpty, { description: '此语言暂无主题区块' }),
      ])
    }
  },
})
