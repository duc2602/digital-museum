import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'

if (process.platform !== 'win32') throw new Error('Use cron on Linux; this helper registers a Windows user task.')
const script = fileURLToPath(new URL('./backup.mjs', import.meta.url))
const suffix = createHash('sha256').update(script).digest('hex').slice(0, 8)
const task = `MuseumCMS-DailyBackup-${suffix}`
const existing = spawnSync('schtasks', ['/Query', '/TN', task], { encoding: 'utf8' })
if (existing.status === 0) {
  console.log(`Backup task already exists: ${task}`)
} else {
  const result = spawnSync('schtasks', ['/Create', '/TN', task, '/SC', 'DAILY', '/ST', '02:00', '/TR', `"${process.execPath}" "${script}"`], { encoding: 'utf8' })
  if (result.status) throw new Error(result.stderr || result.stdout)
  console.log(`Daily backup scheduled at 02:00: ${task}. Docker Desktop must be running.`)
}
