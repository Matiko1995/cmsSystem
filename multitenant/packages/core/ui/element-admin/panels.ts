import { defineComponent, h as view, ref, watch, onBeforeUnmount, type PropType } from 'vue'
import { ElAlert, ElDialog, ElEmpty, ElForm, ElInputNumber, ElMessage, ElSwitch, ElTable, ElTableColumn, ElTabs, ElTabPane, ElTag } from 'element-plus'
import { Upload, Plus } from '@element-plus/icons-vue'
import type { Category, Locale, Settings, Media } from '../../types'
import { siteTemplates, type SiteTemplateId } from '../../themes'
import { BlockFields } from './block-fields'
import { enterpriseHomeCopy, enterpriseHomeFields, setEnterpriseHomeCopy, type EnterpriseHomeKey } from '../../enterprise-home'
import { button, clone, confirmAction, dateLabel, field, input, languageName, requestJson, saveResource, select, uploadAsset, type AdminData, type Section } from './shared'

export const SecondaryPanel = defineComponent({
  props: {
    section: { type: String as PropType<Section>, required: true }, data: { type: Object as PropType<AdminData>, required: true }, locales: { type: Array as PropType<Locale[]>, required: true }, preview: Boolean,
    onRefresh: { type: Function as PropType<() => Promise<void>>, required: true }, onDirty: { type: Function as PropType<(dirty: boolean) => void>, required: true },
    onBusy: { type: Function as PropType<(busy: boolean) => void>, required: true },
  },
  setup(props) {
    const settings = ref(clone(props.data.settings))
    const home = ref(clone(props.data.home))
    const language = ref<Locale>(props.locales.includes('zh') ? 'zh' : props.locales[0])
    const category = ref<(Omit<Category, 'id'> & { id?: string }) | null>(null)
    const inquiry = ref<{ id: string; status: string; note: string } | null>(null)
    const inquiryStatuses = [{ value: 'new', label: '待处理' }, { value: 'contacted', label: '已联系' }, { value: 'resolved', label: '已解决' }, { value: 'closed', label: '已关闭' }]
    const baseline = ref('')
    const busy = ref(false)
    const error = ref('')
    const visibility = ref('public')
    const template = ref(props.data.template as SiteTemplateId)
    const fileInput = ref<HTMLInputElement>()
    function currentValue() { return props.section === 'settings' ? settings.value : props.section === 'home' ? home.value : props.section === 'templates' ? template.value : props.section === 'inquiries' ? inquiry.value : category.value }
    baseline.value = JSON.stringify(currentValue())
    watch([settings, home, template, category, inquiry], () => props.onDirty(JSON.stringify(currentValue()) !== baseline.value), { deep: true })
    watch(busy, value => props.onBusy(value), { flush: 'sync' })
    onBeforeUnmount(() => { props.onDirty(false); props.onBusy(false) })
    async function operation(action: () => Promise<unknown>, success = '修改已保存') {
      if (props.preview || busy.value) return
      busy.value = true
      error.value = ''
      try { await action(); baseline.value = JSON.stringify(currentValue()); props.onDirty(false); await props.onRefresh(); ElMessage.success(success) } catch (failure) { error.value = failure instanceof Error ? failure.message : '操作失败' } finally { busy.value = false }
    }
    async function closeCategory() {
      if (busy.value) return
      if (JSON.stringify(currentValue()) !== baseline.value && !await confirmAction('关闭后，本次未保存的栏目修改将丢失。', '放弃修改', '放弃修改')) return
      category.value = null
      baseline.value = 'null'
      props.onDirty(false)
    }
    async function closeInquiry() {
      if (busy.value) return
      if (JSON.stringify(currentValue()) !== baseline.value && !await confirmAction('本次未保存的跟进记录将丢失。', '放弃修改', '放弃修改')) return
      inquiry.value = null
      baseline.value = 'null'
      props.onDirty(false)
    }
    function editCategory(value?: Category) {
      category.value = value ? clone(value) : { parentId: null, slug: '', name: { en: '', zh: '' }, description: { en: '', zh: '' }, kind: 'list', sort: 0, showInNav: true }
      baseline.value = JSON.stringify(category.value)
    }
    function categoryRows(parentId: string | null = null, ancestors = new Set<string>()): Array<Category & { children?: Category[] }> {
      return props.data.categories.filter(item => item.parentId === parentId && !ancestors.has(item.id)).map(item => ({ ...item, children: categoryRows(item.id, new Set([...ancestors, item.id])) }))
    }
    function availableParents() {
      const excluded = new Set<string>(category.value?.id ? [category.value.id] : [])
      for (let round = 0; round < props.data.categories.length; round++) for (const item of props.data.categories) if (item.parentId && excluded.has(item.parentId)) excluded.add(item.id)
      return props.data.categories.filter(item => !excluded.has(item.id))
    }
    async function chooseFile(event: Event) {
      const element = event.target as HTMLInputElement
      const file = element.files?.[0]
      if (!file) return
      await operation(() => uploadAsset(file, visibility.value), '附件上传成功')
      element.value = ''
    }
    const column = (label: string, render: (row: Category) => unknown, width?: number) => view(ElTableColumn, { label, width }, { default: ({ row }: { row: Category }) => render(row) })
    return () => {
      const disabled = props.preview || busy.value
      const locale = language.value
      const localeTabs = () => view(ElTabs, { modelValue: locale, 'onUpdate:modelValue': (value: string | number) => { if (value === 'en' || value === 'zh') language.value = value } }, { default: () => props.locales.map(item => view(ElTabPane, { label: languageName(item), name: item })) })
      let content
      if (props.section === 'settings') {
        const value = settings.value
        const fields: Array<[keyof Pick<Settings, 'siteName' | 'email' | 'phone' | 'whatsapp' | 'icp'>, string]> = [['siteName', '网站名称'], ['email', '联系邮箱'], ['phone', '联系电话'], ['whatsapp', 'WhatsApp'], ['icp', '备案信息']]
        content = view(ElForm, { labelPosition: 'top', class: 'ep-content-card ep-settings-form', onSubmit: (event: Event) => { event.preventDefault(); void operation(() => saveResource('settings', value)) } }, { default: () => [view('h2', {}, '基本信息'), view('p', { class: 'ep-hint' }, '联系邮箱用于网站展示，不会修改管理员登录账号。'), view('div', { class: 'ep-grid-two' }, [...fields.map(([key, label]) => field(label, input(value[key], text => { value[key] = text }, label, { type: key === 'email' ? 'email' : 'text', maxlength: key === 'siteName' ? 120 : 254 }))), field('网站 Logo', select(value.logo || '', selected => { value.logo = String(selected) || null }, '网站 Logo', [{ label: '使用文字标识', value: '' }, ...props.data.media.filter(asset => asset.visibility === 'public' && asset.mimeType.startsWith('image/')).map(asset => ({ label: asset.filename, value: asset.id }))]))]), localeTabs(), ...(['tagline', 'address', 'copyright'] as const).map(key => field({ tagline: '品牌说明', address: '联系地址', copyright: '版权信息' }[key], input(value[key][locale], text => { value[key][locale] = text }, key))), view('h2', {}, '默认 SEO'), ...(['title', 'description', 'keywords'] as const).map(key => field(`SEO ${key}`, input(value.seo[locale][key], text => { value.seo[locale][key] = text }, `SEO ${key}`, { type: key === 'description' ? 'textarea' : 'text' }))), view('div', { class: 'ep-panel-actions' }, [button('保存设置', () => operation(() => saveResource('settings', value)), { type: 'primary', disabled, loading: busy.value })])] })
      } else if (props.section === 'templates') {
        content = view('section', { class: 'ep-template-panel' }, [
          view('div', { class: 'ep-template-intro' }, [view('div', {}, [view('span', { class: 'ep-template-kicker' }, 'SITE APPEARANCE'), view('h2', {}, '选择网站模板'), view('p', {}, '模板控制前台页面的布局与视觉风格。切换后产品、文章、栏目和媒体仍保留。')]), view('span', { class: 'ep-template-current' }, `当前：${siteTemplates[props.data.template as SiteTemplateId]?.name || props.data.template}`)]),
          view('div', { class: 'ep-template-grid', role: 'radiogroup', 'aria-label': '网站模板' }, Object.entries(siteTemplates).map(([id, item], index) => {
            const selected = template.value === id
            return view('button', { type: 'button', class: ['ep-template-option', selected ? 'is-selected' : ''], role: 'radio', 'aria-checked': selected, onClick: () => { template.value = id as SiteTemplateId } }, [
              view('div', { class: ['ep-template-preview', `is-template-${index + 1}`], 'aria-hidden': 'true' }, [view('i', { class: 'ep-template-preview-bar' }), view('div', { class: 'ep-template-preview-hero' }, [view('i'), view('i')]), view('div', { class: 'ep-template-preview-content' }, [view('i'), view('i'), view('i')])]),
              view('div', { class: 'ep-template-copy' }, [view('div', { class: 'ep-template-name' }, [view('strong', {}, item.name), selected && view(ElTag, { type: 'success', size: 'small', effect: 'light' }, { default: () => '已选择' })]), view('p', {}, item.description), view('div', { class: 'ep-template-meta' }, [view('span', {}, item.tone), ...item.locales.map(locale => view('span', {}, locale))])]),
            ])
          })),
          view('div', { class: 'ep-template-actions' }, [view('p', {}, template.value === props.data.template ? '当前模板已生效。' : '保存后前台将在下次刷新时使用所选模板。'), button('保存并切换模板', () => operation(async () => { await saveResource('template', { template: template.value }); window.location.reload() }, '网站模板已切换'), { type: 'primary', disabled: disabled || template.value === props.data.template, loading: busy.value })]),
        ])
      } else if (props.section === 'home') {
        const enterprise = props.data.template === 'enterprise-standard'
        const copy = enterpriseHomeCopy(home.value[locale])
        const copyFields = enterprise ? [view('h2', {}, '企业模板首页文案'), view('p', { class: 'ep-hint' }, '这些字段会直接用于企业模板首页；留空时使用模板默认文案。'), ...Object.entries(enterpriseHomeFields).map(([key, label]) => field(label, input(copy[key as EnterpriseHomeKey] || '', text => setEnterpriseHomeCopy(home.value[locale], key as EnterpriseHomeKey, text), label, { type: key.includes('Description') || key.includes('Note') ? 'textarea' : 'text', maxlength: 500 })))] : []
        content = view(ElForm, { labelPosition: 'top', class: 'ep-content-card', onSubmit: (event: Event) => event.preventDefault() }, { default: () => [localeTabs(), ...copyFields, view(BlockFields, { key: locale, blocks: home.value[locale].blocks, media: props.data.media, onChange: blocks => { home.value[locale].blocks = blocks } }), view('div', { class: 'ep-panel-actions' }, [button('保存首页区块', () => operation(() => saveResource('home', home.value)), { type: 'primary', disabled, loading: busy.value })])] })
      } else if (props.section === 'categories') {
        const editing = category.value
        content = view('div', {}, [view('div', { class: 'ep-list-toolbar' }, [view('p', { class: 'ep-hint' }, '按层级维护导航；被内容引用的栏目不能直接删除。'), button('新建栏目', () => editCategory(), { type: 'primary', icon: Plus })]), view(ElTable, { data: categoryRows(), rowKey: 'id', defaultExpandAll: true, class: 'ep-content-table' }, { default: () => [column('栏目名称', row => view('div', {}, [view('strong', {}, row.name.zh || row.name.en), view('small', { class: 'ep-cell-subtitle' }, `/${row.slug}`)])), column('类型', row => row.kind === 'list' ? '列表栏目' : '单页栏目', 120), column('导航', row => row.showInNav ? '显示' : '隐藏', 90), column('排序', row => row.sort, 80), column('操作', row => [button('编辑', () => editCategory(row), { text: true, type: 'primary' }), button('删除', async () => { if (await confirmAction('有子栏目或内容引用时无法删除。确认删除这个栏目？', '删除栏目', '删除')) await operation(() => saveResource('categories', { id: row.id }, 'DELETE')) }, { text: true, type: 'danger', disabled })], 150)] }), view(ElDialog, { modelValue: !!editing, title: editing?.id ? '编辑栏目' : '新建栏目', width: 'min(620px, 94vw)', beforeClose: () => { void closeCategory() }, closeOnClickModal: false, appendToBody: true }, { default: () => editing && view(ElForm, { labelPosition: 'top' }, { default: () => [...props.locales.map(item => field(`栏目名称 · ${languageName(item)}`, input(editing.name[item], text => { editing.name[item] = text }, `栏目名称 ${item}`))), field('URL 标识', input(editing.slug, text => { editing.slug = text }, '栏目 URL 标识')), field('上级栏目', select(editing.parentId || '', selected => { editing.parentId = String(selected) || null }, '上级栏目', [{ value: '', label: '顶级栏目' }, ...availableParents().map(item => ({ value: item.id, label: item.name.zh || item.name.en }))])), field('栏目类型', select(editing.kind, selected => { editing.kind = selected as Category['kind'] }, '栏目类型', [{ value: 'list', label: '列表栏目' }, { value: 'page', label: '单页栏目（关联同 URL 标识的单页）' }])), ...props.locales.map(item => field(`栏目说明 · ${languageName(item)}`, input(editing.description?.[item] || '', text => { editing.description = { en: editing.description?.en || '', zh: editing.description?.zh || '', [item]: text } }, `栏目说明 ${item}`, { type: 'textarea' }))), field('排序', view(ElInputNumber, { modelValue: editing.sort, min: 0, precision: 0, 'aria-label': '栏目排序', 'onUpdate:modelValue': (value: number | undefined) => { editing.sort = value ?? 0 } })), field('显示在导航', view(ElSwitch, { modelValue: editing.showInNav, 'aria-label': '显示在导航', 'onUpdate:modelValue': (value: string | number | boolean) => { editing.showInNav = value === true } })), error.value && view(ElAlert, { title: error.value, type: 'error', closable: false })] }), footer: () => [button('取消', closeCategory), button('保存栏目', () => operation(async () => { await saveResource('categories', editing); category.value = null }), { type: 'primary', disabled, loading: busy.value })] })])
      } else if (props.section === 'media') {
        content = view('div', {}, [view('div', { class: 'ep-list-toolbar' }, [select(visibility.value, value => { visibility.value = String(value) }, '附件可见性', [{ value: 'public', label: '公开图片 · 可用于网站' }, { value: 'private', label: '私有附件 · 仅管理员' }], { class: 'ep-category-filter' }), view('input', { ref: fileInput, type: 'file', accept: 'image/png,image/jpeg,image/webp,application/pdf', hidden: true, onChange: chooseFile }), button('上传附件', () => fileInput.value?.click(), { type: 'primary', icon: Upload, disabled, loading: busy.value })]), view('p', { class: 'ep-hint' }, '支持 PNG / JPEG / WebP / PDF，最大 10 MB。PDF 始终作为私有附件；已被引用的图片不能删除。'), props.data.media.length ? view('div', { class: 'ep-media-grid' }, props.data.media.map((asset: Media) => view('article', { class: 'ep-media-card' }, [asset.mimeType.startsWith('image/') ? view('img', { src: `/api/media/${asset.id}`, alt: asset.filename, loading: 'lazy' }) : view('div', { class: 'ep-file-placeholder' }, 'PDF'), view('div', { class: 'ep-media-card-body' }, [view('strong', { title: asset.filename }, asset.filename), view('div', { class: 'ep-media-meta' }, [view(ElTag, { size: 'small', type: asset.visibility === 'public' ? 'success' : 'info' }, { default: () => asset.visibility === 'public' ? '公开' : '私有' }), view('span', {}, `${Math.ceil(asset.size / 1024)} KB`)]), view('div', {}, [view('a', { href: `/api/media/${asset.id}`, target: '_blank', rel: 'noreferrer', class: 'ep-preview-link' }, '查看附件'), button('删除', async () => { if (await confirmAction(`确认删除「${asset.filename}」？文件删除后不可恢复。`, '删除附件', '删除')) await operation(() => requestJson(`/api/media/${asset.id}`, { method: 'DELETE' }), '附件已删除') }, { text: true, type: 'danger', disabled })])])]))): view(ElEmpty, { description: '暂无附件，上传图片后即可用于封面和正文。' })])
      } else {
        content = view(ElTable, { data: props.data.inquiries, class: 'ep-content-table', emptyText: '暂无询盘，收到客户留言后会显示在这里' }, { default: () => [view(ElTableColumn, { label: '客户', minWidth: 190 }, { default: ({ row }: { row: AdminData['inquiries'][number] }) => view('div', {}, [view('strong', {}, row.data.name), view('small', { class: 'ep-cell-subtitle' }, row.data.email), view('small', { class: 'ep-cell-subtitle' }, row.data.company)]) }), view(ElTableColumn, { label: '需求', minWidth: 260 }, { default: ({ row }: { row: AdminData['inquiries'][number] }) => view('p', { class: 'ep-inquiry-message' }, row.data.message) }), view(ElTableColumn, { label: '提交时间', width: 190 }, { default: ({ row }: { row: AdminData['inquiries'][number] }) => dateLabel(row.createdAt) }), view(ElTableColumn, { label: '表单投递', width: 180 }, { default: ({ row }: { row: AdminData['inquiries'][number] }) => [view(ElTag, { type: row.data.netlifyStatus === 'sent' ? 'success' : 'warning' }, { default: () => row.data.netlifyStatus === 'sent' ? '已投递' : '待投递' }), row.data.netlifyStatus !== 'sent' && button('重试', () => operation(async () => { const result = await requestJson<{ delivery: string }>('/api/inquiries/retry', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: row.id }) }); if (result.delivery !== 'sent') throw new Error('投递未完成，请检查 Netlify Forms 配置') }, '已投递到 Netlify Forms'), { text: true, type: 'primary', disabled })] })] })
      }
      if (props.section === 'inquiries') {
        content = view('div', {}, [content, view('h3', {}, '询盘跟进'), ...props.data.inquiries.map(row => view('div', { class: 'ep-list-toolbar', key: row.id }, [view('span', {}, `${row.data.name} · ${inquiryStatuses.find(item => item.value === (row.data.workflowStatus || 'new'))?.label || '待处理'}`), button('处理询盘', () => { inquiry.value = { id: row.id, status: row.data.workflowStatus || 'new', note: row.data.internalNote || '' }; baseline.value = JSON.stringify(currentValue()); error.value = '' }, { disabled })])), view(ElDialog, { modelValue: !!inquiry.value, title: '询盘跟进记录', width: 'min(620px, 94vw)', beforeClose: () => { void closeInquiry() }, closeOnClickModal: false, closeOnPressEscape: false, appendToBody: true }, { default: () => inquiry.value && view(ElForm, { labelPosition: 'top' }, { default: () => [field('处理状态', select(inquiry.value!.status, value => { inquiry.value!.status = String(value) }, '处理状态', inquiryStatuses)), field('内部备注（仅管理员可见）', input(inquiry.value!.note, value => { inquiry.value!.note = value }, '内部跟进备注', { type: 'textarea', maxlength: 5000, rows: 6 })), error.value && view(ElAlert, { title: error.value, type: 'error', closable: false, role: 'alert' })] }), footer: () => [button('取消', closeInquiry, { disabled: busy.value }), button('保存跟进', () => operation(async () => { await requestJson('/api/inquiries/manage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(inquiry.value) }); inquiry.value = null }), { type: 'primary', disabled, loading: busy.value })] })])
      }
      return view('div', { class: 'ep-secondary-panel' }, [error.value && view(ElAlert, { title: error.value, type: 'error', showIcon: true, closable: false, role: 'alert' }), content])
    }
  },
})
