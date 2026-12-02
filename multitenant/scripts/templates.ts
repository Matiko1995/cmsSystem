import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { z } from 'zod'
import { compileCompositionPackage, compilePackage } from '../packages/template-kit/compiler'
import { manifestSchema, routesSchema, seoSchema, settingsSchema } from '../packages/template-kit/contracts'

const root = path.resolve(import.meta.dirname, '..')
const source = path.join(root, 'templates/enterprise-standard')
const bundle = await compilePackage(source)
const composition = await compileCompositionPackage(path.join(root, 'templates/zhongchen-industrial'))
if (!process.argv.includes('--check')) {
  const generated = path.join(root, 'templates/.generated')
  await mkdir(generated, { recursive: true })
  await writeFile(path.join(generated, 'enterprise-standard.json'), `${JSON.stringify(bundle)}\n`)
  await writeFile(path.join(generated, 'zhongchen-industrial.json'), `${JSON.stringify(composition)}\n`)
  await mkdir(path.join(root, 'templates/schemas'), { recursive: true })
  for (const [name, schema] of Object.entries({ template: manifestSchema, routes: routesSchema, seo: seoSchema, settings: settingsSchema })) await writeFile(path.join(root, `templates/schemas/${name}.schema.json`), `${JSON.stringify(z.toJSONSchema(schema), null, 2)}\n`)
  await cp(path.join(source, 'assets'), path.join(root, 'apps/template-preview/public/template-assets'), { recursive: true })
  await cp(path.join(source, 'assets'), path.join(root, 'apps/storefront/public/template-assets'), { recursive: true })
}
const fieldSchema = JSON.parse(await readFile(path.join(source, 'settings.schema.json'), 'utf8'))
for (const field of Object.keys(bundle.settings)) if (!fieldSchema.properties[field]) throw new Error(`Missing settings field: ${field}`)
console.log(`Template ${bundle.manifest.id}@${bundle.manifest.version}: ${Object.keys(bundle.trees).length} pages, ${bundle.manifest.locales.join('/')} locales, validated${process.argv.includes('--check') ? '' : ' and built'}.`)
console.log(`Template ${composition.manifest.id}@${composition.manifest.version}: ${Object.keys(composition.trees).length} layouts, header/banner/context/footer composition validated${process.argv.includes('--check') ? '' : ' and built'}.`)
