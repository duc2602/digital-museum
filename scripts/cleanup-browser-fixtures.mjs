try { process.loadEnvFile('.env') } catch { /* CI supplies env directly */ }
const base = process.env.WEB_TEST_URL ?? 'http://localhost:8080'
const login = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) })
if (!login.ok) throw new Error(`Login failed: ${login.status}`)
const cookie = login.headers.get('set-cookie').split(';')[0]
const candidates = []
let offset = 0
for (;;) {
  const response = await fetch(`${base}/api/artifacts?limit=100&offset=${offset}`, { headers: { cookie } })
  if (!response.ok) throw new Error(`List failed: ${response.status}`)
  const { data } = await response.json()
  candidates.push(...data.items.filter((artifact) => /^UI-SMOKE-[0-9a-f-]{36}$/.test(artifact.accessionNumber) && artifact.translations[0]?.title === 'Hồ sơ kiểm thử trình duyệt'))
  if (!data.hasMore) break
  offset += 100
}
for (const artifact of candidates) {
  const response = await fetch(`${base}/api/artifacts/${artifact.id}`, { method: 'DELETE', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ expectedVersion: artifact.version }) })
  if (!response.ok) throw new Error(`Fixture archive failed: ${response.status}`)
}
console.log(`Archived ${candidates.length} interrupted browser-test fixtures.`)
