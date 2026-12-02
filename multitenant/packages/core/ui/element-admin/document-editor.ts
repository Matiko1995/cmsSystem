import { defineComponent, h as view, onMounted, onBeforeUnmount, ref, shallowRef, watch, type PropType } from 'vue'
import { ElButton, ElButtonGroup, ElDivider, ElMessageBox, ElSelect, ElOption, ElTooltip, ElDialog, ElEmpty } from 'element-plus'
import { Editor } from '@tiptap/core'
import StarterKit from '@tiptap/starter-kit'
import { TableKit } from '@tiptap/extension-table'
import { TextStyleKit } from '@tiptap/extension-text-style'
import TextAlign from '@tiptap/extension-text-align'
import Image from '@tiptap/extension-image'
import type { Media } from '../../types'
import { button } from './shared'

export const DocumentEditor = defineComponent({
  props: {
    value: { type: String, required: true },
    label: { type: String, required: true },
    media: { type: Array as PropType<Media[]>, required: true },
    disabled: Boolean,
    onChange: { type: Function as PropType<(html: string) => void>, required: true },
  },
  setup(props) {
    const surface = ref<HTMLElement>()
    const editor = shallowRef<Editor>()
    const selectionVersion = ref(0)
    const pickingImage = ref(false)
    onMounted(() => {
      editor.value = new Editor({
        element: surface.value,
        extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3, 4] }, link: { openOnClick: false, protocols: ['http', 'https', 'mailto', 'tel'] } }), TableKit.configure({ table: { resizable: false } }), TextStyleKit, TextAlign.configure({ types: ['heading', 'paragraph'] }), Image.configure({ allowBase64: false })],
        content: props.value,
        editable: !props.disabled,
        editorProps: { attributes: { role: 'textbox', 'aria-label': props.label, 'aria-multiline': 'true', class: 'ep-document-content' } },
        onUpdate: ({ editor: current }) => { props.onChange(current.getHTML()); selectionVersion.value++ },
        onSelectionUpdate: () => { selectionVersion.value++ },
        onTransaction: () => { selectionVersion.value++ },
      })
    })
    onBeforeUnmount(() => editor.value?.destroy())
    watch(() => props.disabled, value => editor.value?.setEditable(!value))
    watch(() => props.value, value => { if (editor.value && value !== editor.value.getHTML()) editor.value.commands.setContent(value, { emitUpdate: false }) })
    function tool(label: string, text: string, action: (current: Editor) => void, active?: string, disabled = false) {
      return view(ElTooltip, { content: label, placement: 'top', showAfter: 500 }, { default: () => view(ElButton, { 'aria-label': label, title: label, 'aria-pressed': active ? editor.value?.isActive(active) || false : undefined, class: ['ep-tool', active && editor.value?.isActive(active) ? 'is-active' : ''], disabled: props.disabled || disabled, onMousedown: (event: MouseEvent) => event.preventDefault(), onClick: () => editor.value && action(editor.value) }, { default: () => text }) })
    }
    async function editLink() {
      const current = editor.value
      if (!current) return
      try {
        const response = await ElMessageBox.prompt('输入完整网址；留空可移除当前链接。', '插入或编辑链接', { inputValue: current.getAttributes('link').href || '', inputPlaceholder: 'https://', inputPattern: /^(?:https?:\/\/[^\s]+|mailto:[^\s]+|tel:[+\d-]+)?$/, inputErrorMessage: '请输入 http(s)、mailto 或 tel 链接', confirmButtonText: '应用', cancelButtonText: '取消' })
        if (response.value) current.chain().focus().extendMarkRange('link').setLink({ href: response.value }).run()
        else current.chain().focus().extendMarkRange('link').unsetLink().run()
      } catch {}
    }
    return () => {
      void selectionVersion.value
      const current = editor.value
      const heading = current?.isActive('heading') ? String(current.getAttributes('heading').level) : 'paragraph'
      const images = props.media.filter(asset => asset.visibility === 'public' && asset.mimeType.startsWith('image/'))
      return view('section', { class: 'ep-document-editor', 'aria-label': '文档编辑器' }, [
        view('div', { class: 'ep-document-ribbon', role: 'toolbar', 'aria-label': '正文格式工具栏' }, [
          view(ElButtonGroup, {}, { default: () => [tool('撤销 · Ctrl / ⌘ Z', '↶', instance => instance.chain().focus().undo().run(), undefined, !current?.can().undo()), tool('重做 · Ctrl / ⌘ Shift Z', '↷', instance => instance.chain().focus().redo().run(), undefined, !current?.can().redo())] }),
          view(ElDivider, { direction: 'vertical' }),
          view(ElSelect, { modelValue: heading, 'aria-label': '段落样式', class: 'ep-style-select', disabled: props.disabled, 'onUpdate:modelValue': (value: string) => value === 'paragraph' ? current?.chain().focus().setParagraph().run() : current?.chain().focus().toggleHeading({ level: Number(value) as 1 | 2 | 3 | 4 }).run() }, { default: () => [{ value: 'paragraph', label: '正文' }, ...[1, 2, 3, 4].map(level => ({ value: String(level), label: `标题 ${level}` }))].map(option => view(ElOption, option)) }),
          view(ElSelect, { modelValue: current?.getAttributes('textStyle').fontSize || '16px', 'aria-label': '字号', class: 'ep-size-select', disabled: props.disabled, 'onUpdate:modelValue': (value: string) => current?.chain().focus().setFontSize(value).run() }, { default: () => [12, 14, 16, 18, 20, 24, 32].map(size => view(ElOption, { value: `${size}px`, label: String(size) })) }),
          tool('加粗 · Ctrl / ⌘ B', 'B', instance => instance.chain().focus().toggleBold().run(), 'bold'),
          tool('斜体 · Ctrl / ⌘ I', 'I', instance => instance.chain().focus().toggleItalic().run(), 'italic'),
          tool('下划线 · Ctrl / ⌘ U', 'U', instance => instance.chain().focus().toggleUnderline().run(), 'underline'),
          tool('删除线', 'S̶', instance => instance.chain().focus().toggleStrike().run(), 'strike'),
          view('label', { class: 'ep-color-tool', title: '文字颜色' }, ['A', view('input', { type: 'color', 'aria-label': '文字颜色', value: current?.getAttributes('textStyle').color || '#263445', disabled: props.disabled, onInput: (event: Event) => current?.chain().focus().setColor((event.target as HTMLInputElement).value).run() })]),
          view(ElDivider, { direction: 'vertical' }),
          tool('左对齐', '左', instance => instance.chain().focus().setTextAlign('left').run()),
          tool('居中', '中', instance => instance.chain().focus().setTextAlign('center').run()),
          tool('右对齐', '右', instance => instance.chain().focus().setTextAlign('right').run()),
          tool('项目符号列表', '• 列表', instance => instance.chain().focus().toggleBulletList().run(), 'bulletList'),
          tool('编号列表', '1. 列表', instance => instance.chain().focus().toggleOrderedList().run(), 'orderedList'),
          tool('引用', '“ 引用', instance => instance.chain().focus().toggleBlockquote().run(), 'blockquote'),
          tool('插入链接', '链接', () => { void editLink() }, 'link'),
          tool('插入 3 × 3 表格', '表格', instance => instance.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()),
          tool('从当前租户资源库插入图片', '图片', () => { pickingImage.value = true }),
          tool('清除格式', '清除格式', instance => instance.chain().focus().unsetAllMarks().clearNodes().run()),
        ]),
        current?.isActive('table') && view('div', { class: 'ep-table-tools', role: 'toolbar', 'aria-label': '表格操作' }, [tool('增加一行', '＋ 行', instance => instance.chain().focus().addRowAfter().run()), tool('增加一列', '＋ 列', instance => instance.chain().focus().addColumnAfter().run()), tool('删除当前行', '删除行', instance => instance.chain().focus().deleteRow().run()), tool('删除当前列', '删除列', instance => instance.chain().focus().deleteColumn().run()), tool('删除当前表格', '删除表格', instance => instance.chain().focus().deleteTable().run())]),
        view('div', { class: 'ep-document-desk' }, [view('div', { ref: surface, class: 'ep-document-paper' })]),
        view('div', { class: 'ep-document-status' }, [view('span', {}, `${current?.getText().replace(/\s/g, '').length || 0} 字符`), view('span', {}, 'Tiptap 开源编辑器 · 支持粘贴文本与基础格式')]),
        view(ElDialog, { modelValue: pickingImage.value, 'onUpdate:modelValue': (value: boolean) => { pickingImage.value = value }, title: '插入正文图片', width: 'min(760px, 94vw)', appendToBody: true }, { default: () => images.length ? view('div', { class: 'ep-image-picker' }, images.map(asset => view('button', { type: 'button', class: 'ep-image-choice', onClick: () => { current?.chain().focus().setImage({ src: `/api/media/${asset.id}`, alt: asset.filename }).run(); pickingImage.value = false } }, [view('img', { src: `/api/media/${asset.id}`, alt: asset.filename, loading: 'lazy' }), view('span', {}, asset.filename)]))) : view(ElEmpty, { description: '暂无公开图片。可先通过编辑页右侧上传图片。' }), footer: () => button('取消', () => { pickingImage.value = false }) }),
      ])
    }
  },
})
