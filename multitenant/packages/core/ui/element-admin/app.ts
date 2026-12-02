import { createApp, defineComponent, h as view, onMounted, onBeforeUnmount, ref, watch, type Component, type PropType } from 'vue'
import { ElAlert, ElBreadcrumb, ElBreadcrumbItem, ElConfigProvider, ElEmpty, ElMenu, ElMenuItem, ElMessage, ElPagination, ElTable, ElTableColumn, ElTag, type MenuInstance } from 'element-plus'
import zhCn from 'element-plus/es/locale/lang/zh-cn'
import { Box, Document, Files, FolderOpened, Picture, Setting, ChatLineSquare, Grid, Plus, Search, SwitchButton, Menu as MenuIcon, View, Brush } from '@element-plus/icons-vue'
import { themeConfig } from '../../themes'
import { emptyEntry, type Entry } from '../../types'
import { EntryEditor } from './entry-editor'
import { SecondaryPanel } from './panels'
import { button, clone, confirmAction, dateLabel, entryTitle, input, isKind, names, requestJson, saveResource, sections, select, type AdminData, type AdminProps, type Section } from './shared'

const icons: Record<Section, Component> = { products: Box, articles: Document, pages: Files, categories: FolderOpened, home: Grid, media: Picture, templates: Brush, settings: Setting, inquiries: ChatLineSquare }
const descriptions: Record<Section, string> = { products: '维护产品资料、规格与发布状态。', articles: '专注内容创作，让每一次发布都有条理。', pages: '管理关于我们、服务说明等固定页面。', categories: '组织内容结构，管理多级导航。', home: '在保留品牌版式的同时更新首页内容。', media: '管理当前站点的图片与私有附件。', templates: '选择网站整体版式；内容和媒体不会因切换而删除。', settings: '维护品牌信息、联系方式和全站 SEO。', inquiries: '查看客户需求，跟进表单投递状态。' }
function readRoute(hash: string) {
  const [section, action, id] = hash.replace(/^#/, '').split('/')
  const valid = Object.hasOwn(sections, section) ? section as Section : 'products'
  return { section: valid, edit: isKind(valid) && action === 'edit' && id ? id : null }
}

const AdminApplication = defineComponent({
  props: { initial: { type: Object as PropType<AdminData>, required: true }, preview: Boolean, theme: { type: String, required: true } },
  setup(props) {
    const config = themeConfig(props.theme)
    const data = ref(clone(props.initial))
    const route = ref(readRoute(window.location.hash))
    const editing = ref<ReturnType<typeof emptyEntry> | null>(null)
    const editorSession = ref(0)
    const dirty = ref(false)
    const navigationBusy = ref(false)
    const busy = ref(false)
    const error = ref('')
    const query = ref('')
    const status = ref('all')
    const category = ref('')
    const page = ref(1)
    const mobileMenu = ref(false)
    const activeMenu = ref<MenuInstance>()
    const contentBusy = ref(false)
    let currentHash = window.location.hash || '#products'
    watch([query, status, category], () => { page.value = 1 })
    function applyRoute(hash: string) {
      const next = readRoute(hash)
      if (route.value.section !== next.section) { query.value = ''; status.value = 'all'; category.value = ''; page.value = 1 }
      route.value = next
      editing.value = next.edit && isKind(next.section) ? next.edit === 'new' ? emptyEntry() : clone(data.value[next.section].find(entry => entry.id === next.edit) || null) : null
      dirty.value = false
      error.value = ''
      editorSession.value++
      mobileMenu.value = false
      currentHash = hash
      window.scrollTo({ top: 0 })
    }
    applyRoute(currentHash)
    async function canLeave() {
      if (contentBusy.value || busy.value) { ElMessage.info('正在保存或上传，请稍候再离开'); return false }
      if (!dirty.value) return true
      return confirmAction('当前修改尚未保存。离开后会丢失这些修改，确定继续吗？', '有未保存的修改', '放弃修改并离开')
    }
    async function navigate(hash: string) {
      if (navigationBusy.value || hash === currentHash) return
      navigationBusy.value = true
      try { if (await canLeave()) { window.history.pushState(null, '', hash); applyRoute(hash) } } finally { activeMenu.value?.updateActiveIndex(route.value.section); navigationBusy.value = false }
    }
    async function hashChanged() {
      const next = window.location.hash || '#products'
      if (next === currentHash) return
      if (navigationBusy.value) { window.history.replaceState(null, '', currentHash); return }
      navigationBusy.value = true
      try {
        if (await canLeave()) applyRoute(next)
        else window.history.pushState(null, '', currentHash)
      } finally { activeMenu.value?.updateActiveIndex(route.value.section); navigationBusy.value = false }
    }
    function beforeUnload(event: BeforeUnloadEvent) { if (dirty.value) { event.preventDefault(); event.returnValue = '' } }
    onMounted(() => { window.addEventListener('hashchange', hashChanged); window.addEventListener('beforeunload', beforeUnload) })
    onBeforeUnmount(() => { window.removeEventListener('hashchange', hashChanged); window.removeEventListener('beforeunload', beforeUnload) })
    async function refresh() { data.value = await requestJson<AdminData>('/api/cms/all') }
    async function remove(entry: Entry) {
      const kind = route.value.section
      if (!isKind(kind) || props.preview || busy.value) return
      if (!await confirmAction(`确认删除「${entryTitle(entry)}」？此内容会从当前站点下架，产品的同步下架记录也会保留。`, '删除内容', '确认删除')) return
      busy.value = true
      try { await saveResource(kind, { id: entry.id }, 'DELETE'); await refresh(); ElMessage.success('内容已删除') } catch (failure) { error.value = failure instanceof Error ? failure.message : '删除失败' } finally { busy.value = false }
    }
    function saved(entry: Entry) {
      const kind = route.value.section
      if (!isKind(kind)) return
      data.value[kind] = [entry, ...data.value[kind].filter(item => item.id !== entry.id)]
      const hash = `#${kind}/edit/${entry.id}`
      window.history.replaceState(null, '', hash)
      currentHash = hash
      route.value.edit = entry.id
      dirty.value = false
    }
    async function logout() {
      if (!await canLeave()) return
      try { await requestJson('/api/auth/logout', { method: 'POST' }); dirty.value = false; window.location.assign('/admin/login') } catch (failure) { ElMessage.error(failure instanceof Error ? failure.message : '退出失败') }
    }
    function contentList() {
      const kind = route.value.section
      if (!isKind(kind)) return null
      const entries = data.value[kind]
      const filtered = entries.filter(entry => (status.value === 'all' || entry.status === status.value) && (!category.value || entry.categoryId === category.value) && `${entry.title.en} ${entry.title.zh} ${entry.slug}`.toLowerCase().includes(query.value.trim().toLowerCase())).sort((first, second) => new Date(second.updatedAt).getTime() - new Date(first.updatedAt).getTime())
      const currentPage = Math.min(page.value, Math.max(1, Math.ceil(filtered.length / 10)))
      const rows = filtered.slice((currentPage - 1) * 10, currentPage * 10)
      const edit = (entry: Entry) => navigate(`#${kind}/edit/${entry.id}`)
      const column = (label: string, width: number, render: (entry: Entry) => unknown) => view(ElTableColumn, { label, width }, { default: ({ row }: { row: Entry }) => render(row) })
      return view('section', { class: 'ep-list-panel', 'aria-label': `${names[kind]}列表` }, [
        view('div', { class: 'ep-list-tabs', role: 'group', 'aria-label': '按发布状态筛选' }, [['all', '全部内容'], ['published', '已发布'], ['draft', '草稿']].map(([value, label]) => button(`${label} ${value === 'all' ? entries.length : entries.filter(entry => entry.status === value).length}`, () => { status.value = value }, { text: true, class: status.value === value ? 'is-selected' : '', 'aria-pressed': status.value === value }))),
        view('div', { class: 'ep-list-toolbar' }, [input(query.value, value => { query.value = value }, '搜索内容', { placeholder: '搜索标题或 URL 标识', prefixIcon: Search, clearable: true, class: 'ep-search-input' }), select(category.value, value => { category.value = String(value) }, '筛选栏目', [{ value: '', label: '全部栏目' }, ...data.value.categories.map(item => ({ label: item.name.zh || item.name.en, value: item.id }))], { class: 'ep-category-filter' }), view('span', { class: 'ep-result-count' }, `共 ${filtered.length} 条结果`)]),
        view(ElTable, { data: rows, rowKey: 'id', class: 'ep-content-table', 'aria-label': `${names[kind]}列表表格` }, { default: () => [
          view(ElTableColumn, { label: `${names[kind]}标题`, minWidth: 300 }, { default: ({ row }: { row: Entry }) => view('div', { class: 'ep-entry-cell' }, [row.cover ? view('img', { src: `/api/media/${row.cover}`, alt: '', class: 'ep-list-thumbnail', loading: 'lazy' }) : view('div', { class: 'ep-list-thumbnail ep-thumbnail-placeholder' }, [view(icons[kind])]), view('div', { class: 'ep-entry-cell-text' }, [view('button', { class: 'ep-title-link', type: 'button', onClick: () => edit(row) }, entryTitle(row)), view('small', { class: 'ep-cell-subtitle' }, `/${row.slug}`)])]) }),
          column('状态', 105, row => view(ElTag, { type: row.status === 'published' ? 'success' : 'info', effect: 'light', round: true }, { default: () => row.status === 'published' ? '已发布' : '草稿' })),
          column('所属栏目', 135, row => { const item = data.value.categories.find(item => item.id === row.categoryId); return item?.name.zh || item?.name.en || '未分类' }),
          column('最后修改', 190, row => dateLabel(row.updatedAt)),
          column('操作', 135, row => [button('编辑', () => edit(row), { text: true, type: 'primary', 'aria-label': `编辑 ${entryTitle(row)}` }), button('删除', () => remove(row), { text: true, type: 'danger', disabled: props.preview || busy.value, 'aria-label': `删除 ${entryTitle(row)}` })]),
        ], empty: () => view(ElEmpty, { description: entries.length ? '没有匹配的内容，试试其他关键词或清除筛选。' : `还没有${names[kind]}，点击右上角开始创建。` }, { default: () => entries.length ? button('清除筛选', () => { query.value = ''; status.value = 'all'; category.value = '' }) : button(`新建${names[kind]}`, () => navigate(`#${kind}/edit/new`), { type: 'primary' }) }) }),
        view('div', { class: 'ep-list-footer' }, [view('span', { class: 'ep-hint' }, '按最后修改时间排序 · 每页 10 条'), view(ElPagination, { total: filtered.length, pageSize: 10, currentPage, 'onUpdate:currentPage': (value: number) => { page.value = value }, layout: 'prev, pager, next', background: true, hideOnSinglePage: false })]),
      ])
    }
    return () => {
      const section = route.value.section
      const isEditor = !!route.value.edit
      return view(ElConfigProvider, { locale: zhCn }, { default: () => view('div', { class: ['ep-admin', isEditor ? 'is-editing' : '', mobileMenu.value ? 'is-menu-open' : ''] }, [
        mobileMenu.value && view('button', { class: 'ep-menu-backdrop', 'aria-label': '关闭导航', onClick: () => { mobileMenu.value = false } }),
        view('aside', { class: 'ep-sidebar' }, [
          view('a', { class: 'ep-brand', href: config.home, target: '_blank', rel: 'noreferrer' }, [view('span', { class: 'ep-brand-mark' }, data.value.settings.siteName.slice(0, 1)), view('div', {}, [view('strong', {}, data.value.settings.siteName), view('small', {}, '内容管理工作台')])]),
          view('div', { class: 'ep-nav-label' }, '内容与站点'),
          view(ElMenu, { ref: activeMenu, defaultActive: section, onSelect: (key: string) => { void navigate(`#${key}`) }, class: 'ep-navigation' }, { default: () => Object.entries(sections).map(([key, label]) => view(ElMenuItem, { index: key, key }, { default: () => [view(icons[key as Section], { class: 'ep-menu-icon' }), view('span', {}, label)] })) }),
          view('div', { class: 'ep-sidebar-bottom' }, [view('span', { class: 'ep-tenant-indicator' }, [view('i'), props.preview ? '只读迁移预览' : '独立客户工作区']), view('small', {}, '仅管理当前站点的内容与资源'), view('a', { href: config.home, target: '_blank', rel: 'noreferrer' }, '访问网站 ↗')]),
        ]),
        view('div', { class: 'ep-workspace' }, [
          view('header', { class: 'ep-topbar' }, [view('div', { class: 'ep-topbar-left' }, [button('菜单', () => { mobileMenu.value = !mobileMenu.value }, { icon: MenuIcon, text: true, class: 'ep-mobile-menu', 'aria-label': '展开导航', 'aria-expanded': mobileMenu.value }), view(ElBreadcrumb, { separator: '/' }, { default: () => [view(ElBreadcrumbItem, {}, { default: () => data.value.settings.siteName }), view(ElBreadcrumbItem, {}, { default: () => sections[section] }), isEditor && view(ElBreadcrumbItem, {}, { default: () => route.value.edit === 'new' ? '新建内容' : '编辑内容' })] })]), view('div', { class: 'ep-topbar-actions' }, [view(ElTag, { type: props.preview ? 'warning' : 'success', effect: 'plain', size: 'small' }, { default: () => props.preview ? '预览模式' : '当前租户' }), view('a', { href: config.home, target: '_blank', rel: 'noreferrer', class: 'ep-preview-link' }, [view(View), '预览网站']), !props.preview && button('退出', logout, { icon: SwitchButton, text: true })])]),
          view('main', { class: ['ep-main', isEditor ? 'ep-editor-main-area' : ''] }, [
            props.preview && view(ElAlert, { title: '只读预览：可试用编辑界面，保存、上传和删除不会执行。', type: 'warning', showIcon: true, closable: false, class: 'ep-preview-notice' }),
            error.value && view(ElAlert, { title: error.value, type: 'error', showIcon: true, closable: false, role: 'alert' }),
            isEditor ? editing.value && isKind(section) ? view(EntryEditor, { key: editorSession.value, initial: editing.value, data: data.value, kind: section, locales: config.locales, theme: props.theme, preview: props.preview, onBack: () => { void navigate(`#${section}`) }, onDirty: (value: boolean) => { dirty.value = value }, onBusy: (value: boolean) => { contentBusy.value = value }, onSaved: saved, onMedia: refresh }) : view(ElEmpty, { description: '内容不存在或已删除，请返回列表重新选择。' }, { default: () => button('返回列表', () => navigate(`#${section}`)) }) : [
              view('div', { class: 'ep-page-heading' }, [view('div', {}, [view('h1', {}, sections[section]), view('p', {}, descriptions[section])]), isKind(section) && button(`新建${names[section]}`, () => navigate(`#${section}/edit/new`), { type: 'primary', icon: Plus, size: 'large' })]),
              isKind(section) ? contentList() : view(SecondaryPanel, { key: section, section, data: data.value, locales: config.locales, preview: props.preview, onRefresh: refresh, onDirty: (value: boolean) => { dirty.value = value }, onBusy: (value: boolean) => { contentBusy.value = value } }),
            ],
          ]),
          view('footer', { class: 'ep-workspace-footer' }, [view('span', {}, `${data.value.settings.siteName} · 内容管理`), view('span', {}, `${config.locales.join(' / ').toUpperCase()} · 租户数据隔离`)]),
        ]),
      ]) })
    }
  },
})

export function mountAdmin(target: HTMLElement, props: AdminProps) {
  const app = createApp(AdminApplication, props)
  app.mount(target)
  return () => app.unmount()
}
