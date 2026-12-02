import path from 'node:path'
import { mkdir, readFile, writeFile, chmod, cp, symlink, rm } from 'node:fs/promises'
import { createHash, randomBytes } from 'node:crypto'
import { root, project, runtime, snapshot, exists, run, pgBin, safeEnv, isAlive, lockLifecycle } from './common.mjs'

await mkdir(runtime, { recursive: true, mode: 0o700 })
await chmod(runtime, 0o700)
lockLifecycle()
if (await exists(path.join(runtime, 'processes.json'))) {
  const processes = JSON.parse(await readFile(path.join(runtime, 'processes.json'), 'utf8'))
  if (Object.values(processes).some(isAlive)) throw new Error('Stop validation services before preparing a new snapshot')
}
const source = JSON.parse(await readFile(path.join(root, 'auth-source.json'), 'utf8'))
const archive = path.join(runtime, 'auth.tar.gz')
const authSource = path.join(runtime, 'auth-source')
if (!await exists(archive)) {
  const proxy = process.env.HTTPS_PROXY || process.env.https_proxy
  run('curl', [...(proxy ? ['--proxy', proxy] : []), '--fail', '--location', '--connect-timeout', '15', '--max-time', '180', source.archive, '-o', archive])
}
if (createHash('sha256').update(await readFile(archive)).digest('hex') !== source.sha256) throw new Error('Auth source checksum mismatch')
if (!await exists(path.join(authSource, 'go.mod'))) {
  await mkdir(authSource, { recursive: true })
  run('tar', ['-xzf', archive, '--strip-components=1', '-C', authSource])
}
if (!await exists(path.join(runtime, 'auth'))) {
  run('go', ['build', '-buildvcs=false', '-p', '4', '-ldflags', `-X github.com/supabase/auth/internal/utilities.Version=${source.tag}`, '-o', path.join(runtime, 'auth'), '.'], {
    cwd: authSource,
    env: { ...safeEnv(), CGO_ENABLED: '0', GOPROXY: process.env.GOPROXY || 'https://proxy.golang.org,direct', ...(process.env.HTTPS_PROXY ? { HTTPS_PROXY: process.env.HTTPS_PROXY } : {}) },
  })
}
const secretPath = path.join(runtime, 'credentials.json')
if (!await exists(secretPath)) {
  const password = () => randomBytes(24).toString('hex')
  await writeFile(secretPath, JSON.stringify({ pgPassword: password(), authPassword: password(), webPassword: password(), syncPassword: password(), jwtSecret: password(), blobToken: password(), tenantPasswords: { zhongchen: password(), canghan: password() }, platformPassword: password() }, null, 2), { mode: 0o600 })
}
const credentials = JSON.parse(await readFile(secretPath, 'utf8'))
await writeFile(path.join(runtime, 'pg-password'), credentials.pgPassword, { mode: 0o600 })
const pgdata = path.join(runtime, 'postgres')
if (!await exists(path.join(pgdata, 'PG_VERSION'))) run(path.join(pgBin(), 'initdb'), ['-D', pgdata, '-U', 'validation_owner', '--auth=scram-sha-256', '--pwfile', path.join(runtime, 'pg-password'), '--encoding=UTF8', '--no-locale'])
const excluded = new Set(['node_modules', '.next', '.netlify', 'next-env.d.ts', 'tsconfig.tsbuildinfo'])
await rm(snapshot, { recursive: true, force: true })
await mkdir(snapshot, { recursive: true })
for (const directory of ['apps', 'packages', 'templates']) await cp(path.join(project, directory), path.join(snapshot, directory), { recursive: true, filter: filename => !(directory === 'apps' && path.basename(filename) === '.next') && !excluded.has(path.basename(filename)) && !path.basename(filename).startsWith('.env') })
await cp(path.join(project, 'package.json'), path.join(snapshot, 'package.json'))
if (!await exists(path.join(snapshot, 'node_modules'))) await symlink(path.join(project, 'node_modules'), path.join(snapshot, 'node_modules'), 'dir')
console.log('Native CMS snapshot and pinned Supabase Auth ready. Existing apps, databases and cloud configuration untouched.')
