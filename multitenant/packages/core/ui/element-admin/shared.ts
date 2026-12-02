import { h as view, type VNodeChild } from 'vue'
import { ElButton, ElFormItem, ElInput, ElOption, ElSelect, ElMessageBox } from 'element-plus'
import type { SiteData, Media, ContentKind, Entry, Locale } from '../../types'

export type AdminData = SiteData & { template: string; media: Media[]; inquiries: Array<{ id: string; data: Record<string, string>; createdAt: string }> }
export type AdminProps = { initial: AdminData; preview: boolean; theme: string }
export const sections = { products: '产品管理', articles: '文章管理', pages: '单页管理', categories: '栏目导航', home: '首页区块', media: '附件资源', templates: '网站模板', settings: '系统设置', inquiries: '客户询盘' }
export type Section = keyof typeof sections
export const names: Record<ContentKind, string> = { products: '产品', articles: '文章', pages: '单页' }
export const clone = <Value>(value: Value): Value => JSON.parse(JSON.stringify(value))
export const languageName = (locale: Locale) => locale === 'zh' ? '中文' : 'English'
export const entryTitle = (entry: Entry) => entry.title.zh || entry.title.en || '未命名内容'
export const dateLabel = (value: string) => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
export const isKind = (value: string): value is ContentKind => ['products', 'articles', 'pages'].includes(value)
export function field(label: string, content: VNodeChild, hint?: string) {
  return view(ElFormItem, { label }, { default: () => [content, hint && view('div', { class: 'ep-hint' }, hint)] })
}
export function input(value: string, update: (value: string) => void, label: string, extra: Record<string, unknown> = {}) {
  return view(ElInput, { modelValue: value, 'onUpdate:modelValue': update, 'aria-label': label, ...extra })
}
export function select(value: string | number, update: (value: string | number) => void, label: string, options: Array<{ value: string | number; label: string }>, extra: Record<string, unknown> = {}) {
  return view(ElSelect, { modelValue: value, 'onUpdate:modelValue': update, 'aria-label': label, filterable: true, emptyValues: [undefined, null], ...extra }, { default: () => options.map(option => view(ElOption, { key: option.value, ...option })) })
}
export function button(label: string, action: () => unknown, extra: Record<string, unknown> = {}) {
  return view(ElButton, { onClick: action, ...extra }, { default: () => label })
}
export async function confirmAction(message: string, title = '确认操作', confirmButtonText = '确认') {
  try { await ElMessageBox.confirm(message, title, { confirmButtonText, cancelButtonText: '取消', type: 'warning', closeOnClickModal: false, distinguishCancelAndClose: true }); return true } catch { return false }
}
export async function requestJson<Value>(url: string, options?: RequestInit): Promise<Value> {
  const response = await fetch(url, { cache: 'no-store', ...options })
  const result = await response.json().catch(() => null)
  if (!response.ok) throw new Error(response.status === 401 ? '登录已过期。请先保留当前内容，再重新登录。' : result?.error || `操作失败（${response.status}），请稍后重试`)
  if (!result) throw new Error('服务器返回了无效结果，请重试')
  return result as Value
}
export function saveResource<Value>(resource: string, value: unknown, method = 'POST') {
  return requestJson<Value>(`/api/cms/${resource}`, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })
}
export async function uploadAsset(file: File, visibility = 'public') {
  if (file.size > 10 * 1024 * 1024) throw new Error('文件不能超过 10 MB')
  return requestJson<{ id: string; url: string; visibility: string }>('/api/media', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), 'X-Visibility': visibility }, body: file })
}
