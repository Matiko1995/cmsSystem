import path from 'node:path'
import { readFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { runtime, project, ports, pgBin, run, connection } from './common.mjs'

export async function startDatabase(credentials) {
  const binaries = pgBin()
  const data = path.join(runtime, 'postgres')
  if (spawnSync(path.join(binaries, 'pg_ctl'), ['-D', data, 'status'], { stdio: 'ignore' }).status !== 0) run(path.join(binaries, 'pg_ctl'), ['-D', data, '-l', path.join(runtime, 'postgres.log'), '-o', `-h 127.0.0.1 -p ${ports.postgres} -k ''`, '-w', 'start'])
  const cluster = connection(credentials, 'validation_owner', 'postgres')
  try {
    if (!(await cluster`select 1 from pg_database where datname = 'cms_validation'`).length) await cluster.unsafe('create database cms_validation')
  } finally { await cluster.end() }
  const database = connection(credentials)
  try {
    if (!(await database`select to_regclass('public.validation_marker') as marker`)[0].marker) {
      await database.begin(async transaction => {
        if (!/^[a-f0-9]{48}$/.test(credentials.authPassword)) throw new Error('Invalid local credential')
        await transaction.unsafe(`create role auth_admin login nosuperuser nocreatedb nocreaterole noinherit password '${credentials.authPassword}'`)
        await transaction.unsafe('create schema auth authorization auth_admin; revoke all on schema auth from public')
        for (const filename of ['001_platform.sql', '002_tenant_factory.sql', '003_sync.sql', '004_forms_and_catalog.sql', '005_tenant_templates.sql']) await transaction.unsafe(await readFile(path.join(project, 'database', filename), 'utf8'))
        for (const [role, password] of [['cms_web', credentials.webPassword], ['cms_sync', credentials.syncPassword]]) {
          if (!/^[a-f0-9]{48}$/.test(password)) throw new Error('Invalid local credential')
          await transaction.unsafe(`alter role ${role} login nosuperuser nobypassrls password '${password}'`)
        }
        await transaction.unsafe('revoke connect on database cms_validation from public; grant connect on database cms_validation to validation_owner, auth_admin, cms_web, cms_sync')
        await transaction.unsafe("create table validation_marker (purpose text primary key); insert into validation_marker values ('native-cms-local-validation-v1')")
      })
    }
    if ((await database`select purpose from validation_marker`)[0].purpose !== 'native-cms-local-validation-v1') throw new Error('Unexpected local database marker')
    if (!(await database`select 1 from pg_roles where rolname = 'postgres'`).length) await database.unsafe('create role postgres nologin nosuperuser nobypassrls')
    await database.unsafe('alter role auth_admin in database cms_validation set search_path = auth')
  } finally { await database.end() }
}

export async function applyPostAuthMigrations(credentials) {
  const database = connection(credentials)
  try {
    await database.unsafe(await readFile(path.join(project, 'database', '006_platform_tenant_onboarding.sql'), 'utf8'))
  } finally { await database.end() }
}
