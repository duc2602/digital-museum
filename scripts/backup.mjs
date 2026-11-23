import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const project = fileURLToPath(new URL('../', import.meta.url))
const root = resolve(project, 'backups')
const compose = ['compose', '--env-file', '.env', '-f', 'infra/docker/docker-compose.yml']
function docker(args, binary = false) {
  const result = spawnSync('docker', args, { cwd: project, encoding: binary ? undefined : 'utf8', maxBuffer: 1024 * 1024 * 1024 })
  if (result.status !== 0) throw new Error(String(result.stderr || result.error || 'Docker command failed'))
  return result.stdout
}
mkdirSync(root, { recursive: true })
const folder = join(root, new Date().toISOString().replaceAll(':', '-'))
mkdirSync(folder)
// Pause writers so the database and object-storage archive describe one consistent state.
docker([...compose, 'stop', 'api', 'worker'])
try {
  const dump = docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc'], true)
  writeFileSync(join(folder, 'database.dump'), dump)
  const objects = docker([...compose, 'exec', '-T', 'minio', 'tar', '-C', '/bitnami/minio', '-czf', '-', 'data'], true)
  writeFileSync(join(folder, 'objects.tar.gz'), objects)
  const counts = JSON.parse(docker([...compose, 'exec', '-T', 'postgres', 'sh', '-c', 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -At -c "SELECT json_build_object(\'users\',(SELECT count(*) FROM users),\'artifacts\',(SELECT count(*) FROM artifacts),\'auditEvents\',(SELECT count(*) FROM audit_events),\'mediaFiles\',(SELECT count(*) FROM media_files),\'revisions\',(SELECT count(*) FROM artifact_revisions),\'collections\',(SELECT count(*) FROM collections),\'publications\',(SELECT count(*) FROM publications),\'visits\',(SELECT count(*) FROM public_visits));"']).trim())
  writeFileSync(join(folder, 'manifest.json'), JSON.stringify({ createdAt: new Date().toISOString(), databaseBytes: dump.length, objectBytes: objects.length, databaseSha256: createHash('sha256').update(dump).digest('hex'), objectsSha256: createHash('sha256').update(objects).digest('hex'), counts }, null, 2))
  const complete = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory() && existsSync(join(root, entry.name, 'manifest.json'))).map((entry) => entry.name).sort()
  for (const name of complete.slice(0, Math.max(0, complete.length - 7))) rmSync(join(root, name), { recursive: true })
  console.log(`Backup ready: ${folder}`)
} finally {
  docker([...compose, 'start', 'api', 'worker'])
}
