import path from 'node:path'
import { readFile, writeFile, open } from 'node:fs/promises'
import { spawn, spawnSync } from 'node:child_process'
import { root, runtime, snapshot, ports, tenants, platformHost, secrets, exists, safeEnv, databaseUrl, jwt, blobsContext, isAlive, waitFor, http, lockLifecycle } from './common.mjs'
import { startDatabase, applyPostAuthMigrations } from './database.mjs'
import { seed } from './seed.mjs'

lockLifecycle()
const credentials = await secrets()
const stateFile = path.join(runtime, 'processes.json')
const state = await exists(stateFile) ? JSON.parse(await readFile(stateFile, 'utf8')) : {}
async function launch(name, command, args, environment = {}, cwd = runtime) {
  if (state[name] && isAlive(state[name])) {
    const commandLine = spawnSync('ps', ['-p', String(state[name]), '-o', 'command='], { encoding: 'utf8' }).stdout || ''
    if (!commandLine.includes(root)) throw new Error(`Unexpected existing ${name} process`)
    return
  }
  const log = await open(path.join(runtime, `${name}.log`), 'a', 0o600)
  const child = spawn(command, args, { cwd, env: { ...safeEnv(), ...environment }, detached: true, stdio: ['ignore', log.fd, log.fd] })
  await new Promise((resolve, reject) => { child.once('spawn', resolve); child.once('error', reject) })
  child.unref()
  await log.close()
  state[name] = child.pid
  await writeFile(stateFile, JSON.stringify(state), { mode: 0o600 })
}
await startDatabase(credentials)
await launch('auth', path.join(runtime, 'auth'), [], {
  GOTRUE_API_HOST: '127.0.0.1', PORT: String(ports.auth), API_EXTERNAL_URL: `http://127.0.0.1:${ports.gateway}/auth/v1`,
  GOTRUE_DB_DRIVER: 'postgres', DATABASE_URL: databaseUrl(credentials, 'auth_admin'), DB_NAMESPACE: 'auth', GOTRUE_DB_MAX_POOL_SIZE: '5',
  GOTRUE_SITE_URL: `http://${tenants[0].host}`, GOTRUE_URI_ALLOW_LIST: tenants.map(tenant => `http://${tenant.host}`).join(','),
  GOTRUE_JWT_SECRET: credentials.jwtSecret, GOTRUE_JWT_AUD: 'authenticated', GOTRUE_JWT_DEFAULT_GROUP_NAME: 'authenticated', GOTRUE_JWT_ADMIN_ROLES: 'service_role', GOTRUE_JWT_EXP: '3600',
  GOTRUE_DISABLE_SIGNUP: 'true', GOTRUE_EXTERNAL_EMAIL_ENABLED: 'true', GOTRUE_EXTERNAL_PHONE_ENABLED: 'false', GOTRUE_MAILER_AUTOCONFIRM: 'true',
})
await waitFor(`http://127.0.0.1:${ports.auth}/health`, 'Supabase Auth', state.auth)
await applyPostAuthMigrations(credentials)
await launch('gateway', process.execPath, [path.join(root, 'gateway.mjs')])
await launch('blobs', process.execPath, [path.join(root, 'blobs.mjs')])
await waitFor(`http://127.0.0.1:${ports.gateway}/health`, 'Auth gateway', state.gateway)
for (let attempt = 0; attempt < 60; attempt++) {
  try { await fetch(`http://127.0.0.1:${ports.blobs}`, { signal: AbortSignal.timeout(500) }); break } catch { if (attempt === 59) throw new Error('Blobs emulator did not start'); await new Promise(resolve => setTimeout(resolve, 500)) }
}
await seed(credentials)
const environment = {
  NODE_ENV: 'development', CMS_MODE: 'live', CMS_DATABASE_URL: databaseUrl(credentials, 'cms_web'),
  NEXT_PUBLIC_SUPABASE_URL: `http://127.0.0.1:${ports.gateway}`, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: jwt(credentials, 'anon'),
  NETLIFY_BLOBS_CONTEXT: blobsContext(credentials), CMS_ALLOWED_TENANT_IDS: tenants.map(tenant => tenant.id).join(','),
}
for (const app of ['storefront', 'platform']) {
  await launch(app, process.execPath, [path.join(snapshot, 'node_modules/next/dist/bin/next'), 'dev', path.join(snapshot, 'apps', app), '--webpack', '--hostname', '127.0.0.1', '--port', String(ports[app])], {
    ...environment, ...(app === 'platform' ? { CMS_PLATFORM_HOST: platformHost, SYNC_DATABASE_URL: databaseUrl(credentials, 'cms_sync') } : {}),
  }, snapshot)
}
await waitFor(`http://127.0.0.1:${ports.platform}/admin/login`, 'Platform', state.platform)
const storefront = await http(tenants[0].host, '/admin/login')
if (storefront.status !== 200) throw new Error(`Storefront not ready (${storefront.status}); inspect runtime/storefront.log`)
console.log(`Ready: http://${tenants[0].host}/admin | http://${tenants[1].host}/admin | http://${platformHost}/admin`)
console.log('Local passwords: validation/runtime/credentials.json; do not commit or share them.')
