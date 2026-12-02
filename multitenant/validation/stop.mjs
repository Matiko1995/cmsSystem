import path from 'node:path'
import { readFile, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { root, runtime, exists, pgBin, isAlive, lockLifecycle } from './common.mjs'

lockLifecycle()
const stateFile = path.join(runtime, 'processes.json')
const state = await exists(stateFile) ? JSON.parse(await readFile(stateFile, 'utf8')) : {}
for (const [name, pid] of Object.entries(state).reverse()) {
  const command = spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8' }).stdout || ''
  if (!command) continue
  if (!command.includes(root)) {
    const proc = spawnSync('ps', ['-p', String(pid), '-o', 'comm='], { encoding: 'utf8' }).stdout?.trim() || ''
    if (!proc) continue
    throw new Error(`Refusing to stop unexpected process ${pid}`)
  }
  process.kill(-pid, 'SIGTERM')
  for (let attempt = 0; attempt < 100 && isAlive(pid); attempt++) await new Promise(resolve => setTimeout(resolve, 100))
  if (isAlive(pid)) throw new Error(`${name} is still stopping; rerun stop before restarting`)
  console.log(`Stopped validation ${name}`)
}
await writeFile(stateFile, '{}', { mode: 0o600 })
const binaries = pgBin()
const data = path.join(runtime, 'postgres')
if (spawnSync(path.join(binaries, 'pg_ctl'), ['-D', data, 'status'], { stdio: 'ignore' }).status === 0) {
  const stopped = spawnSync(path.join(binaries, 'pg_ctl'), ['-D', data, '-m', 'fast', '-w', 'stop'], { stdio: 'inherit' })
  if (stopped.status !== 0) throw new Error('Validation PostgreSQL did not stop')
}
console.log('Validation services stopped; test data retained. Existing 3000/3100/3200 services untouched.')
