import { readFile, readdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import path from 'node:path'
import postgres from 'postgres'

const url = process.env.MIGRATION_DATABASE_URL
if (!url) throw new Error('Set MIGRATION_DATABASE_URL to the maintenance connection; this is never an application secret.')
const connection = postgres(url, { max: 1, prepare: false })
try {
  await connection`create schema if not exists cms_migrations`
  await connection`create table if not exists cms_migrations.applied (name text primary key, digest text not null, applied_at timestamptz not null default now())`
  for (const filename of (await readdir(path.resolve(import.meta.dirname, '../database'))).filter(name => name.endsWith('.sql')).sort()) {
    const text = await readFile(path.resolve(import.meta.dirname, '../database', filename), 'utf8')
    const digest = createHash('sha256').update(text).digest('hex')
    await connection.begin(async transaction => {
      await transaction`select pg_advisory_xact_lock(731924)`
      const applied = await transaction`select digest from cms_migrations.applied where name = ${filename}`
      if (applied[0]) { if (applied[0].digest !== digest) throw new Error(`Applied migration changed: ${filename}`); return }
      await transaction.unsafe(text)
      await transaction`insert into cms_migrations.applied(name, digest) values (${filename}, ${digest})`
      console.log(`Applied ${filename}`)
    })
  }
  for (const [variable, role] of [['CMS_DATABASE_URL', 'cms_web'], ['SYNC_DATABASE_URL', 'cms_sync']]) {
    const runtimeUrl = process.env[variable]
    if (!runtimeUrl) continue
    const credentials = new URL(runtimeUrl)
    if (decodeURIComponent(credentials.username).split('.')[0] !== role || !credentials.password) throw new Error(`${variable} must use ${role} with an explicit password`)
    const statements = await connection`select format('alter role %I login password %L', ${role}::text, ${decodeURIComponent(credentials.password)}::text) as statement`
    await connection.unsafe(statements[0].statement)
    console.log(`Configured restricted ${role} login`)
  }
} finally { await connection.end() }
