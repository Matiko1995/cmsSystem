import { defineComponent, h as view, ref, watch, onMounted, onBeforeUnmount, type PropType } from 'vue'
import { ElAlert, ElCollapse, ElCollapseItem, ElDatePicker, ElForm, ElMessage, ElTabPane, ElTabs, ElTag } from 'element-plus'
import { ArrowLeft, Check, Upload, View } from '@element-plus/icons-vue'
import { entrySchema, type Entry, type EntryInput, type ContentKind, type Locale, type Media } from '../../types'
import { publicPath } from '../../themes'
import { DocumentEditor } from './document-editor'
import { BlockFields } from './block-fields'
import { button, clone, confirmAction, dateLabel, field, input, languageName, names, saveResource, select, uploadAsset, type AdminData } from './shared'

export const EntryEditor = defineComponent({
  props: {
    initial: { type: Object as PropType<EntryInput>, required: true }, data: { type: Object as PropType<AdminData>, required: true }, kind: { type: String as PropType<ContentKind>, required: true },
    locales: { type: Array as PropType<Locale[]>, required: true }, theme: { type: String, required: true }, preview: Boolean,
    onBack: { type: Function as PropType<() => void>, required: true }, onDirty: { type: Function as PropType<(dirty: boolean) => void>, required: true },
    onBusy: { type: Function as PropType<(busy: boolean) => void>, required: true },
    onSaved: { type: Function as PropType<(entry: Entry) => void>, required: true }, onMedia: { type: Function as PropType<() => Promise<void>>, required: true },
  },
  setup(props) {
    const value = ref(clone(props.initial))
    const baseline = ref(JSON.stringify(value.value))
    const locale = ref<Locale>(props.locales.includes('zh') ? 'zh' : props.locales[0])
    const saving = ref(false)
    const uploading = ref(false)
    const error = ref('')
    const savedAt = ref('')
    const fileInput = ref<HTMLInputElement>()
    const seoOpen = ref<string[]>([])
    watch(value, current => props.onDirty(JSON.stringify(current) !== baseline.value), { deep: true })
    watch([saving, uploading], () => props.onBusy(saving.value || uploading.value), { flush: 'sync' })
    watch(error, message => { if (message) ElMessage.error(message) })
    async function save(status: 'draft' | 'published') {
      if (saving.value || uploading.value || props.preview) return
      error.value = ''
      if (!props.locales.some(language => value.value.title[language].trim())) { error.value = '请先填写内容标题'; return }
      if (status === 'published' && !value.value.title[props.locales[0]].trim()) { locale.value = props.locales[0]; error.value = `发布前请填写 ${languageName(props.locales[0])} 标题`; return }
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.value.slug)) { error.value = '请填写 URL 标识，仅使用小写字母、数字和单个短横线'; return }
      if (status === 'draft' && value.value.status === 'published' && !await confirmAction('保存为草稿会将这条内容从前台下架。确认继续？', '下架内容', '确认下架')) return
      const next = { ...clone(value.value), status, publishedAt: status === 'published' ? value.value.publishedAt || new Date().toISOString() : value.value.publishedAt }
      const parsed = entrySchema.safeParse(next)
      if (!parsed.success) { error.value = parsed.error.issues.map(issue => `${issue.path.join('.')}：${issue.message}`).join('；'); return }
      saving.value = true
      try {
        const saved = await saveResource<Entry>(props.kind, parsed.data)
        value.value = clone(saved)
        baseline.value = JSON.stringify(value.value)
        props.onDirty(false)
        savedAt.value = dateLabel(saved.updatedAt)
        props.onSaved(saved)
        ElMessage.success(status === 'published' ? '已保存并发布到当前站点' : '草稿已保存，访客不可见')
      } catch (failure) { error.value = failure instanceof Error ? failure.message : '保存失败，当前编辑内容已保留' } finally { saving.value = false }
    }
    async function upload(event: Event) {
      const element = event.target as HTMLInputElement
      const file = element.files?.[0]
      if (!file || props.preview) return
      uploading.value = true
      try { const asset = await uploadAsset(file); value.value.cover = asset.id; await props.onMedia(); ElMessage.success('图片已上传并设为封面，也可在正文工具栏中插入') } catch (failure) { error.value = failure instanceof Error ? failure.message : '上传失败' } finally { uploading.value = false; element.value = '' }
    }
    function shortcut(event: KeyboardEvent) { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') { event.preventDefault(); void save(value.value.status) } }
    onMounted(() => window.addEventListener('keydown', shortcut))
    onBeforeUnmount(() => { window.removeEventListener('keydown', shortcut); props.onDirty(false); props.onBusy(false) })
    return () => {
      const entry = value.value
      const language = locale.value
      const dirty = JSON.stringify(entry) !== baseline.value
      const noun = names[props.kind]
      const disabled = props.preview || saving.value || uploading.value
      const images = props.data.media.filter(asset => asset.visibility === 'public' && asset.mimeType.startsWith('image/'))
      const path = publicPath(props.theme, language, props.kind === 'pages' ? `/${entry.slug}` : `/${props.kind}/${entry.slug}`)
      return view('div', { class: 'ep-entry-workspace', 'data-editor-kind': props.kind }, [
        view('div', { class: 'ep-editor-actions' }, [
          view('div', { class: 'ep-editor-heading' }, [button('返回列表', props.onBack, { icon: ArrowLeft, disabled: saving.value }), view('div', {}, [view('h1', {}, `${entry.id ? '编辑' : '新建'}${noun}`), view('span', { class: ['ep-save-state', dirty ? 'is-dirty' : ''], role: 'status' }, saving.value ? '正在保存…' : dirty ? '有未保存的修改' : savedAt.value ? `已保存 · ${savedAt.value}` : entry.id ? '所有更改已保存' : '尚未保存')])]),
          view('div', { class: 'ep-action-buttons' }, [
            entry.id && entry.status === 'published' && view('a', { href: path, target: '_blank', rel: 'noreferrer', class: 'ep-preview-link' }, [view(View), '查看已发布版本']),
            button(entry.status === 'published' ? '下架为草稿' : '保存草稿', () => save('draft'), { disabled, loading: saving.value }),
            button(entry.status === 'published' ? '保存更新' : `发布${noun}`, () => save('published'), { type: 'primary', icon: Check, disabled, loading: saving.value }),
          ]),
        ]),
        error.value && view(ElAlert, { title: error.value, type: 'error', showIcon: true, closable: false, role: 'alert', class: 'ep-editor-error' }),
        view(ElForm, { labelPosition: 'top', onSubmit: (event: Event) => { event.preventDefault(); void save(entry.status) }, class: 'ep-editor-grid' }, { default: () => [
          view('div', { class: 'ep-editor-main' }, [
            view('section', { class: 'ep-content-card ep-entry-basics' }, [
              view(ElTabs, { modelValue: language, 'onUpdate:modelValue': (next: string | number) => { if (next === 'en' || next === 'zh') locale.value = next } }, { default: () => props.locales.map(item => view(ElTabPane, { label: languageName(item), name: item })) }),
              field(`${noun}标题 · ${languageName(language)}`, input(entry.title[language], text => { entry.title[language] = text }, `${noun}标题`, { placeholder: `输入${noun}标题`, maxlength: 200, size: 'large', class: 'ep-title-input' })),
              field('内容摘要', input(entry.summary[language], text => { entry.summary[language] = text }, '内容摘要', { placeholder: '用简短的文字介绍内容，显示在列表和分享摘要中', type: 'textarea', autosize: { minRows: 2, maxRows: 5 }, maxlength: 1000, showWordLimit: true })),
            ]),
            view('div', { class: 'ep-body-label' }, [view('h2', {}, entry.blocks?.[language]?.length ? '主题内容区块' : '正文编辑'), view('span', {}, 'Ctrl / ⌘ S 保存当前状态')]),
            entry.blocks?.[language]?.length ? view('div', { class: 'ep-content-card' }, [view(BlockFields, { key: language, blocks: entry.blocks[language], media: props.data.media, onChange: blocks => { entry.blocks = { en: entry.blocks?.en || [], zh: entry.blocks?.zh || [], [language]: blocks } } })]) : view(DocumentEditor, { key: language, value: entry.body[language], label: `正文 · ${languageName(language)}`, disabled: saving.value, media: props.data.media, onChange: html => { entry.body[language] = html } }),
            props.kind === 'products' && view('section', { class: 'ep-content-card ep-specs' }, [view('h2', {}, `产品规格 · ${languageName(language)}`), ...entry.specifications.map((specification, index) => view('div', { class: 'ep-spec-row', key: index }, [input(specification.label[language], text => { specification.label[language] = text }, `规格名称 ${index + 1}`, { placeholder: '规格名称' }), input(specification.value[language], text => { specification.value[language] = text }, `规格值 ${index + 1}`, { placeholder: '规格值' }), button('移除', () => entry.specifications.splice(index, 1), { text: true, type: 'danger', 'aria-label': `移除规格 ${index + 1}` })])), button('＋ 添加规格', () => entry.specifications.push({ label: { en: '', zh: '' }, value: { en: '', zh: '' } }), { disabled: entry.specifications.length >= 80 })]),
            props.kind === 'products' && view('section', { class: 'ep-content-card ep-specs ep-variants' }, [
              view('div', { class: 'ep-section-heading' }, [view('h2', {}, '产品型号 / 变体'), view('p', { class: 'ep-hint' }, '同一张图片可以被多个型号复用；删除媒体前会检查引用。')]),
              ...entry.variants.map((variant, index) => view('div', { class: 'ep-variant-card', key: variant.id || index }, [
                view('div', { class: 'ep-variant-heading' }, [view('strong', {}, `型号 ${index + 1}`), button('移除型号', () => entry.variants.splice(index, 1), { text: true, type: 'danger' })]),
                view('div', { class: 'ep-spec-row' }, [input(variant.modelNumber, text => { variant.modelNumber = text }, '型号 / 标号', { placeholder: '例如 M6×20' }), select(variant.image || '', selected => { variant.image = String(selected) || null }, '型号图片（可复用）', [{ value: '', label: '不使用单独图片' }, ...images.map(asset => ({ value: asset.id, label: asset.filename }))])]),
                view('div', { class: 'ep-spec-row' }, [input(variant.label[language], text => { variant.label[language] = text }, `型号说明 · ${languageName(language)}`, { placeholder: '型号名称或说明' })]),
                ...variant.specifications.map((specification, specIndex) => view('div', { class: 'ep-spec-row', key: `${variant.id || index}-${specIndex}` }, [input(specification.label[language], text => { specification.label[language] = text }, '变体规格名称', { placeholder: '规格名称' }), input(specification.value[language], text => { specification.value[language] = text }, '变体规格值', { placeholder: '规格值' }), button('移除', () => variant.specifications.splice(specIndex, 1), { text: true, type: 'danger' })])),
                button('＋ 添加型号规格', () => variant.specifications.push({ label: { en: '', zh: '' }, value: { en: '', zh: '' } }), { disabled: variant.specifications.length >= 40 }),
              ])),
              button('＋ 添加产品型号', () => entry.variants.push({ id: crypto.randomUUID(), modelNumber: '', label: { en: '', zh: '' }, image: null, specifications: [] }), { disabled: entry.variants.length >= 100 }),
            ]),
          ]),
          view('aside', { class: 'ep-editor-inspector', 'aria-label': '内容设置' }, [
            view('section', { class: 'ep-content-card' }, [view('h2', {}, '发布设置'), view('div', { class: 'ep-status-line' }, [view('span', {}, '当前状态'), view(ElTag, { type: entry.status === 'published' ? 'success' : 'info', effect: 'light' }, { default: () => entry.status === 'published' ? '已发布' : '草稿' })]), field('所属栏目', select(entry.categoryId || '', selected => { entry.categoryId = String(selected) || null }, '所属栏目', [{ value: '', label: '未分类' }, ...props.data.categories.map(category => ({ value: category.id, label: category.name.zh || category.name.en }))])), field('URL 标识', input(entry.slug, text => { entry.slug = text }, 'URL 标识', { placeholder: 'article-title', maxlength: 160 }), '小写字母、数字和短横线；已发布内容修改后旧链接将失效。'), field('显示发布时间', view(ElDatePicker, { modelValue: entry.publishedAt ? new Date(entry.publishedAt) : null, 'onUpdate:modelValue': (date: Date | null) => { entry.publishedAt = date ? date.toISOString() : null }, type: 'datetime', placeholder: '首次发布时自动设置', 'aria-label': '显示发布时间' }), '这是页面显示时间，不是定时发布。')]),
            view('section', { class: 'ep-content-card' }, [view('h2', {}, '封面图片'), entry.cover ? view('img', { class: 'ep-cover-preview', src: `/api/media/${entry.cover}`, alt: '当前内容封面' }) : view('div', { class: 'ep-cover-placeholder' }, [view(Upload), view('span', {}, '尚未设置封面')]), select(entry.cover || '', selected => { entry.cover = String(selected) || null }, '封面图片', [{ value: '', label: '不使用封面' }, ...images.map(asset => ({ value: asset.id, label: asset.filename }))]), view('input', { ref: fileInput, type: 'file', accept: 'image/png,image/jpeg,image/webp', hidden: true, onChange: upload }), button('上传新图片', () => fileInput.value?.click(), { icon: Upload, loading: uploading.value, disabled, class: 'ep-upload-button' }), view('p', { class: 'ep-hint' }, 'PNG / JPEG / WebP，最大 10 MB。图片仅属于当前租户。')]),
            view('section', { class: 'ep-content-card ep-seo-panel' }, [view(ElCollapse, { modelValue: seoOpen.value, 'onUpdate:modelValue': (next: string | number | Array<string | number>) => { seoOpen.value = (Array.isArray(next) ? next : [next]).map(String) } }, { default: () => view(ElCollapseItem, { title: `搜索引擎设置 · ${languageName(language)}`, name: 'seo' }, { default: () => [field('SEO 标题', input(entry.seo[language].title, text => { entry.seo[language].title = text }, 'SEO 标题', { maxlength: 160, placeholder: '留空使用内容标题' })), field('SEO 描述', input(entry.seo[language].description, text => { entry.seo[language].description = text }, 'SEO 描述', { type: 'textarea', rows: 3, maxlength: 500 })), field('关键词', input(entry.seo[language].keywords, text => { entry.seo[language].keywords = text }, '关键词', { maxlength: 500, placeholder: '以逗号分隔' }))] }) })]),
          ]),
        ] }),
      ])
    }
  },
})
