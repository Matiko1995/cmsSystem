import assert from 'node:assert/strict'
import test from 'node:test'
import { cleanHtml, richTextMediaIds } from '../packages/core/sanitize'

const mediaId = '30000000-0000-4000-8000-000000000002'

test('document formatting survives server sanitization and a second read', () => {
  const source = '<h1 style="text-align:center">Title</h1><p><u>Underline</u><span style="font-size:24px;color:#087f78">Color</span></p><table><tbody><tr><th colspan="2">Header</th></tr><tr><td rowspan="2">Body</td><td>Value</td></tr></tbody></table>'
  const clean = cleanHtml(source)
  assert.match(clean, /text-align:center/)
  assert.match(clean, /font-size:24px;color:#087f78/)
  assert.match(clean, /<u>Underline<\/u>/)
  assert.match(clean, /colspan="2"/)
  assert.match(clean, /rowspan="2"/)
  assert.equal(cleanHtml(clean), clean)
})

test('only tenant-relative media URLs survive and their IDs are collected', () => {
  const clean = cleanHtml(`<img src="/api/media/${mediaId}" alt="Diagram" onerror="alert(1)"><img src="https://foreign.example/a.png"><img src="data:image/png;base64,a"><img src="//foreign.example/a.png"><img src="/api/media/${mediaId}?tracking=1">`)
  assert.equal((clean.match(/<img/g) || []).length, 1)
  assert.ok(!clean.includes('onerror'))
  assert.deepEqual(richTextMediaIds(clean, clean), [mediaId])
})

test('active content, unsafe links and arbitrary CSS are discarded', () => {
  const clean = cleanHtml('<script>alert(1)</script><iframe src="https://foreign.example"></iframe><a href="javascript:alert(1)" onclick="alert(1)">link</a><span style="position:fixed;background:url(https://foreign.example);font-size:999px;color:expression(alert(1))">text</span>')
  for (const unsafe of ['<script', '<iframe', 'javascript:', 'onclick', 'position:', 'background:', '999px', 'expression']) assert.ok(!clean.includes(unsafe), unsafe)
  assert.match(clean, /rel="noopener noreferrer"/)
})

test('malformed IDs and lookalike attributes cannot become media references', () => {
  const clean = cleanHtml(`<img src="/api/media/invalid"><p data-src="/api/media/${mediaId}">Text</p><img src="/api/media/${mediaId.toUpperCase()}" />`)
  assert.deepEqual(richTextMediaIds(clean), [mediaId])
  assert.equal((clean.match(/<img/g) || []).length, 1)
})
