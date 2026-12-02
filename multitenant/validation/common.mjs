import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readFile, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { createHmac } from 'node:crypto'
import { request as httpRequest } from 'node:http'
import { openSync, closeSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs'
import postgres from 'postgres'

export const root = fileURLToPath(new URL('.', import.meta.url))
export const project = path.resolve(root, '..')
export const runtime = path.join(root, 'runtime')
export const snapshot = path.join(runtime, 'project')
export const ports = { postgres: 55446, auth: 54392, gateway: 54391, blobs: 54393, storefront: 3410, platform: 3420 }
export const tenants = [
  { name: '众晨 · 本地验证', theme: 'zhongchen', id: '10000000-0000-4000-8000-000000000101', host: 'zhongchen.localhost:3410', email: 'zhongchen-admin@example.test' },
  { name: '沧瀚 · 本地验证', theme: 'canghan', id: '10000000-0000-4000-8000-000000000102', host: 'canghan.localhost:3410', email: 'canghan-admin@example.test' },
]
export const platformHost = 'localhost:3420'
export const platformEmail = 'platform-admin@example.test'
export const sharedId = '30000000-0000-4000-8000-000000000001'
export const privateMediaId = '30000000-0000-4000-8000-000000000002'
export const exists = filename => access(filename).then(() => true, () => false)
export const secrets = async () => JSON.parse(await readFile(path.join(runtime, 'credentials.json'), 'utf8'))
export function run(command, args, options = {}) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', ...options })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(`${command} failed (${result.status})`)
  return result.stdout?.toString().trim()
}
export function pgBin() {
  return process.env.CMS_VALIDATION_PG_BIN || path.join(run('brew', ['--prefix', 'postgresql@16'], { stdio: 'pipe' }), 'bin')
}
export const safeEnv = () => ({ PATH: process.env.PATH, HOME: process.env.HOME, TMPDIR: process.env.TMPDIR, LANG: 'en_US.UTF-8' })
export function connection(credentials, role = 'validation_owner', database = 'cms_validation') {
  if (!['cms_validation', 'postgres'].includes(database)) throw new Error('Not a validation database')
  const password = role === 'cms_web' ? credentials.webPassword : role === 'cms_sync' ? credentials.syncPassword : role === 'auth_admin' ? credentials.authPassword : credentials.pgPassword
  return postgres({ host: '127.0.0.1', port: ports.postgres, database, username: role, password, max: 3, onnotice: () => {} })
}
export function databaseUrl(credentials, role) {
  const password = role === 'auth_admin' ? credentials.authPassword : role === 'cms_web' ? credentials.webPassword : credentials.syncPassword
  return `postgres://${role}:${password}@127.0.0.1:${ports.postgres}/cms_validation`
}
export function jwt(credentials, role) {
  const encode = data => Buffer.from(JSON.stringify(data)).toString('base64url')
  const body = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ role, iss: 'cms-local-validation', aud: 'authenticated', iat: Math.floor(Date.now() / 1000), exp: Math.floor(Date.now() / 1000) + 86400 })].join('.')
  return body + '.' + createHmac('sha256', credentials.jwtSecret).update(body).digest('base64url')
}
export function blobsContext(credentials) {
  return Buffer.from(JSON.stringify({ apiURL: `http://127.0.0.1:${ports.blobs}`, siteID: 'cms-local-validation', token: credentials.blobToken })).toString('base64')
}
export function isAlive(pid) { try { process.kill(pid, 0); return true } catch { return false } }
export function lockLifecycle() {
  const filename = path.join(runtime, 'lifecycle.lock')
  let descriptor
  try { descriptor = openSync(filename, 'wx', 0o600) } catch (error) {
    if (error.code !== 'EEXIST') throw error
    const pid = Number(readFileSync(filename, 'utf8'))
    if (!pid || isAlive(pid)) throw new Error('Another validation lifecycle command is running')
    unlinkSync(filename)
    descriptor = openSync(filename, 'wx', 0o600)
  }
  writeFileSync(descriptor, String(process.pid))
  closeSync(descriptor)
  process.once('exit', () => { try { if (readFileSync(filename, 'utf8') === String(process.pid)) unlinkSync(filename) } catch {} })
}
export function http(host, pathname, { method = 'GET', headers = {}, body, timeout = 600000 } = {}) {
  const port = host.endsWith(`:${ports.platform}`) ? ports.platform : ports.storefront
  return new Promise((resolve, reject) => {
    const request = httpRequest({ hostname: '127.0.0.1', port, path: pathname, method, headers: { Host: host, ...(body === undefined ? {} : { 'Content-Length': Buffer.byteLength(body) }), ...headers } }, response => {
      const chunks = []
      response.on('data', chunk => chunks.push(chunk))
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, bytes: Buffer.concat(chunks), text: Buffer.concat(chunks).toString('utf8') }))
      response.on('error', reject)
    })
    request.on('error', reject)
    request.setTimeout(timeout, () => request.destroy(new Error('Local HTTP request timed out')))
    request.end(body)
  })
}
export async function waitFor(url, label, pid) {
  for (let attempt = 0; attempt < 120; attempt++) {
    if (pid && !isAlive(pid)) throw new Error(`${label} exited; inspect validation/runtime/*.log`)
    try { if ((await fetch(url, { signal: AbortSignal.timeout(1500) })).ok) return } catch {}
    await new Promise(resolve => setTimeout(resolve, 500))
  }
  throw new Error(`${label} not ready; inspect validation/runtime/*.log`)
}
