import assert from 'node:assert/strict'
import test from 'node:test'
import { entrySchema, emptyEntry } from '../packages/core/types'

test('product variants can share an image but model numbers and ids remain unique', () => {
  const image = '30000000-0000-4000-8000-000000000002'
  const base = { ...emptyEntry(), slug: 'variant-product', title: { en: 'Variant product', zh: '变体产品' } }
  const valid = entrySchema.safeParse({ ...base, variants: [
    { id: '30000000-0000-4000-8000-000000000003', modelNumber: 'M6', label: { en: '', zh: '' }, image, specifications: [] },
    { id: '30000000-0000-4000-8000-000000000004', modelNumber: 'M8', label: { en: '', zh: '' }, image, specifications: [] },
  ] })
  assert.equal(valid.success, true)
  const duplicateModel = entrySchema.safeParse({ ...base, variants: [
    { modelNumber: 'M6', label: { en: '', zh: '' }, image, specifications: [] },
    { modelNumber: 'm6', label: { en: '', zh: '' }, image, specifications: [] },
  ] })
  assert.equal(duplicateModel.success, false)
})
