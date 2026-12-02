import type { Locale } from './types'

export const themes = {
  zhongchen: { name: '众晨', locales: ['en', 'zh'] as Locale[], home: '/en', previewId: '00000000-0000-4000-8000-000000000001', styles: ['/themes/zhongchen/hero.css', '/themes/zhongchen/homepage.css'] },
  canghan: { name: '沧瀚', locales: ['en'] as Locale[], home: '/', previewId: '00000000-0000-4000-8000-000000000002', styles: ['/themes/canghan/style.css', '/themes/canghan/cms.css'] },
} as const
export type ThemeId = keyof typeof themes
export function isTheme(value: string): value is ThemeId { return Object.hasOwn(themes, value) }
export function themeConfig(value: string) { if (!isTheme(value)) throw new Error('Unknown tenant theme'); return themes[value] }
export const siteTemplates = {
  'zhongchen-industrial': { name: '众晨工业站', description: '强调材料、制造能力与工程应用，适合工业品企业官网。', locales: ['中文', 'English'], tone: '工业定制' },
  'enterprise-standard': { name: '标准企业外贸站', description: '结构清晰、信息密度均衡，适合通用企业展示与外贸获客。', locales: ['中文', 'English'], tone: '通用标准' },
} as const
export type SiteTemplateId = keyof typeof siteTemplates
export function isSiteTemplate(value: string): value is SiteTemplateId { return Object.hasOwn(siteTemplates, value) }
export function publicPath(theme: string, locale: Locale, suffix = '') { return theme === 'canghan' ? suffix || '/' : `/${locale}${suffix}` }
export function canghanInterest(value: string) {
  const aliases: Record<string, string> = { 'camera-general': 'hs-camera', 'reader-general': 'vs-series', '3d-general': 'sd-series', 'lens-general': 'lens-canghan', 'custom-camera': 'custom', 'custom-reader': 'custom', 'custom-3d': 'custom', 'custom-consult': 'custom', 'custom-system': 'custom', 'custom-solution': 'custom' }
  return aliases[value] || value
}
