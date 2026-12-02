import { createServer, request as proxyRequest } from 'node:http'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { ports, secrets } from './common.mjs'

const credentials = await secrets()
function validKey(value) {
  try {
    const [header, payload, signature] = String(value).split('.')
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString())
    const expected = createHmac('sha256', credentials.jwtSecret).update(`${header}.${payload}`).digest()
    const supplied = Buffer.from(signature, 'base64url')
    return JSON.parse(Buffer.from(header, 'base64url').toString()).alg === 'HS256'
      && ['anon', 'service_role'].includes(decoded.role) && decoded.exp > Date.now() / 1000
      && supplied.length === expected.length && timingSafeEqual(expected, supplied)
  } catch { return false }
}
const server = createServer((incoming, outgoing) => {
  const endpoint = new URL(incoming.url, `http://127.0.0.1:${ports.gateway}`)
  if (endpoint.pathname === '/health') { outgoing.end('local-auth-gateway'); return }
  if (!endpoint.pathname.startsWith('/auth/v1/') || !validKey(incoming.headers.apikey)) {
    outgoing.writeHead(401); outgoing.end(); return
  }
  const pathname = endpoint.pathname.slice('/auth/v1'.length)
  if (!/^\/(health|settings|token|logout|user|admin\/users(?:\/[a-f0-9-]+)?)$/.test(pathname)) {
    outgoing.writeHead(404); outgoing.end(); return
  }
  const headers = { ...incoming.headers, host: `127.0.0.1:${ports.auth}` }
  delete headers.connection
  const upstream = proxyRequest({ hostname: '127.0.0.1', port: ports.auth, path: pathname + endpoint.search, method: incoming.method, headers, timeout: 15000 }, response => {
    outgoing.writeHead(response.statusCode, response.headers)
    response.pipe(outgoing)
  })
  upstream.on('timeout', () => upstream.destroy())
  upstream.on('error', () => { if (!outgoing.headersSent) outgoing.writeHead(502); outgoing.end() })
  let bytes = 0
  incoming.on('data', chunk => {
    bytes += chunk.length
    if (bytes > 1024 * 1024) { upstream.destroy(); incoming.destroy() }
  })
  incoming.pipe(upstream)
})
server.listen(ports.gateway, '127.0.0.1', () => console.log('Local Supabase Auth gateway ready'))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
