import path from 'node:path'
import { mkdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { createServerAdapter } from '@whatwg-node/server'
import { BlobsServer } from '@netlify/blobs/server'
import { runtime, project, ports, secrets } from './common.mjs'

const credentials = await secrets()
const version = JSON.parse(await readFile(path.join(project, 'node_modules/@netlify/blobs/package.json'), 'utf8')).version
if (version !== '10.7.13') throw new Error('Revalidate the loopback adapter before changing @netlify/blobs version')
const directory = path.join(runtime, 'blobs')
await mkdir(directory, { recursive: true, mode: 0o700 })
const blobs = new BlobsServer({ directory, token: credentials.blobToken })
if (typeof blobs.handleRequest !== 'function') throw new Error('Unsupported Blobs server interface')
blobs.address = `http://127.0.0.1:${ports.blobs}`
const server = createServer(createServerAdapter(request => blobs.handleRequest(request)))
server.listen(ports.blobs, '127.0.0.1', () => console.log('Official Netlify Blobs emulator ready on loopback only'))
process.on('SIGTERM', () => server.close(() => process.exit(0)))
