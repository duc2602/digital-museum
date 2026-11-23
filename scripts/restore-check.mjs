import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'

const root = resolve('backups')
const latest = readdirSync(root).filter((name) => existsSync(join(root, name, 'manifest.json'))).sort().at(-1)
if (!process.argv[2] && !latest) throw new Error('No complete backup exists. Run pnpm backup first.')
const folder = process.argv[2] ? resolve(process.argv[2]) : join(root, latest)
const compose = ['compose', '--env-file', '.env', '-f', 'infra/docker/docker-compose.yml']
const name = `restore_${randomUUID().replaceAll('-', '')}`
function docker(args, input) {
  const result = spawnSync('docker', args, { encoding: 'utf8', input, maxBuffer: 1024 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(String(result.stderr || result.error))
  return result.stdout
}
const dump = readFileSync(join(folder, 'database.dump'))
const objects = readFileSync(join(folder, 'objects.tar.gz'))
const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'))
if (manifest.databaseSha256 && manifest.databaseSha256 !== createHash('sha256').update(dump).digest('hex')) throw new Error('DB archive checksum mismatch')
if (manifest.objectsSha256 && manifest.objectsSha256 !== createHash('sha256').update(objects).digest('hex')) throw new Error('Object archive checksum mismatch')
const start = Date.now()
docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', `createdb -U "$POSTGRES_USER" ${name}`])
try {
  docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', `pg_restore --exit-on-error -U "$POSTGRES_USER" -d ${name}`], dump)
  const hasCollections = docker([...compose,'exec','-T','postgres','sh','-c',`psql -U "$POSTGRES_USER" -d ${name} -At -c "SELECT CASE WHEN to_regclass('public.collections') IS NULL THEN 'no' ELSE 'yes' END;"`]).trim()==='yes'
  const extended=hasCollections?",'collections',(SELECT count(*) FROM collections),'publications',(SELECT count(*) FROM publications),'visits',(SELECT count(*) FROM public_visits)":''
  const count = docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', `psql -U "$POSTGRES_USER" -d ${name} -At -c "SELECT json_build_object('users',(SELECT count(*) FROM users),'artifacts',(SELECT count(*) FROM artifacts),'auditEvents',(SELECT count(*) FROM audit_events),'mediaFiles',(SELECT count(*) FROM media_files),'revisions',(SELECT count(*) FROM artifact_revisions)${extended});"`]).trim()
  if (manifest.counts) {
    const restored = JSON.parse(count)
    for (const key of Object.keys(manifest.counts)) if (manifest.counts[key] !== restored[key]) throw new Error(`Restored count mismatch: ${key}`)
  }
  docker(['volume', 'create', name])
  docker(['run', '--rm', '-i', '-v', `${name}:/restore`, 'alpine:3.21', 'tar', '-xzf', '-', '-C', '/restore'], objects)
  const files = docker(['run', '--rm', '-v', `${name}:/restore:ro`, 'alpine:3.21', 'sh', '-c', 'find /restore -type f | wc -l']).trim()
  console.log(JSON.stringify({ restoreCheck: 'PASS', backup: folder, databaseCounts: JSON.parse(count), restoredObjectFiles: Number(files), elapsedSeconds: (Date.now()-start)/1000 }))
} finally {
  docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', `dropdb -U "$POSTGRES_USER" ${name}`])
  docker(['volume', 'rm', name])
}
