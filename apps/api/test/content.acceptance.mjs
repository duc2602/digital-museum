// Real PostgreSQL + MinIO + Redis acceptance test in an isolated, disposable database/bucket.
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { randomUUID, createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { PrismaClient } from '@prisma/client'
import { Client } from 'minio'
import sharp from 'sharp'
import { cpus, platform, totalmem } from 'node:os'
import { makeRadioGlb, makeDemoWav, makeDemoPdf, makeDemoVideo } from '../prisma/demo-multimedia.mjs'

const directory = fileURLToPath(new URL('../', import.meta.url))
const name = `acceptance_${randomUUID().replaceAll('-', '')}`
const source = new PrismaClient()
const url = new URL(process.env.DATABASE_URL)
url.pathname = `/${name}`
const password = randomUUID() + randomUUID()
const bucket = name.replaceAll('_', '-')
const env = { ...process.env, DATABASE_URL: url.toString(), MINIO_BUCKET: bucket, MINIO_PUBLIC_ENDPOINT: process.env.MINIO_ENDPOINT ?? 'localhost', MINIO_PUBLIC_PORT: process.env.MINIO_PORT ?? '9000', PORT: '3100', ADMIN_EMAIL: `admin@${name}.test`, ADMIN_PASSWORD: password }
const database = new PrismaClient({ datasourceUrl: env.DATABASE_URL })
const minio = new Client({ endPoint: env.MINIO_ENDPOINT ?? 'localhost', port: Number(env.MINIO_PORT ?? 9000), useSSL: false, accessKey: env.MINIO_ACCESS_KEY, secretKey: env.MINIO_SECRET_KEY })
const children = []
let output = ''
function start(module) {
  const child = spawn(process.execPath, [module], { cwd: directory, env, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk) => { output = (output + chunk).slice(-20000) })
  children.push(child)
}
function command(args) {
  const result = spawnSync('pnpm', args, { cwd: directory, env, encoding: 'utf8', shell: process.platform === 'win32' })
  if (result.status) throw new Error(result.stderr + result.stdout)
}
const base = 'http://127.0.0.1:3100'
async function call(path, { method = 'GET', body, cookie, status = 200 } = {}) {
  const options = { method, headers: { ...(body === undefined ? {} : { 'Content-Type': 'application/json' }), ...(cookie ? { cookie } : {}) } }
  if (body !== undefined) options.body = JSON.stringify(body)
  const response = await fetch(`${base}${path}`, options)
  const text = await response.text()
  assert.equal(response.status, status, `${method} ${path}: ${text}`)
  return { data: text && JSON.parse(text).data, cookie: response.headers.get('set-cookie')?.split(';')[0], response }
}
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

try {
  await source.$executeRawUnsafe(`CREATE DATABASE "${name}"`)
  command(['db:deploy'])
  command(['db:seed'])
  start('dist/main.js'); start('dist/worker.js')
  let ready = false
  for (let index = 0; index < 60; index++) {
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break } } catch { /* server starting */ }
    await pause(500)
  }
  assert.ok(ready, `API failed to start: ${output}`)
  const admin = await call('/auth/login', { method: 'POST', body: { email: env.ADMIN_EMAIL, password } })
  assert.ok(!admin.data.permissions.includes('workflow:review'), 'Admin must not implicitly approve')
  assert.ok(!admin.data.permissions.includes('publication:write'), 'Admin must not implicitly publish')
  const roles = (await call('/users/roles', { cookie: admin.cookie })).data
  async function createUser(label, codes) {
    const user = await call('/users', { cookie: admin.cookie, method: 'POST', status: 201, body: { email: `${label}@${name}.test`, displayName: label, initialPassword: password, reason: 'Acceptance test fixture', roleIds: roles.filter((role) => codes.includes(role.code)).map((role) => role.id) } })
    const login = await call('/auth/login', { method: 'POST', body: { email: user.data.email, password } })
    return { ...user.data, cookie: login.cookie }
  }
  const editor = await createUser('Editor', ['EDITOR', 'REVIEWER'])
  const reviewer = await createUser('Reviewer', ['REVIEWER', 'PUBLISHER'])
  const outsider = await createUser('OtherEditor', ['EDITOR'])
  const category=(await call('/catalogs',{cookie:admin.cookie,method:'POST',status:201,body:{code:name.toUpperCase(),name:'Danh mục kiểm thử'}})).data
  const term=(await call(`/catalogs/${category.id}/terms`,{cookie:admin.cookie,method:'POST',status:201,body:{code:'HISTORY',label:'Lịch sử quân sự',description:'Thuật ngữ kiểm thử'}})).data
  assert.equal((await call(`/catalogs/${category.id}/terms`,{cookie:editor.cookie})).data.length,1)
  const artifact = (await call('/artifacts', { method: 'POST', cookie: editor.cookie, status: 201, body: { accessionNumber: name, title: 'Hiện vật kiểm thử',termIds:[term.id] } })).data
  await call(`/artifacts/${artifact.id}`, { method: 'PATCH', cookie: outsider.cookie, status: 403, body: { expectedVersion: 1, title: 'Unauthorized' } })
  await call(`/artifacts/${artifact.id}/media/upload-sessions`, { method: 'POST', cookie: outsider.cookie, status: 403, body: { originalName: 'image.png', mimeType: 'image/png', byteSize: 5, checksumSha256: '0'.repeat(64) } })
  const input = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#227744' } }).png().toBuffer()
  const session = (await call(`/artifacts/${artifact.id}/media/upload-sessions`, { cookie: editor.cookie, method: 'POST', status: 201, body: { originalName: 'artifact.png', mimeType: 'image/png', byteSize: input.length, checksumSha256: createHash('sha256').update(input).digest('hex') } })).data
  assert.equal((await fetch(session.uploadUrl, { method: 'PUT', body: input, headers: { 'Content-Type': 'image/png' } })).status, 200)
  await call(`/media/upload-sessions/${session.id}/finalize`, { cookie: editor.cookie, method: 'POST', status: 201 })
  let workspace
  for (let index = 0; index < 60; index++) {
    workspace = (await call(`/artifacts/${artifact.id}/content`, { cookie: editor.cookie })).data
    if (workspace.media[0].status === 'READY') break
    await pause(500)
  }
  assert.equal(workspace.media[0].status, 'READY', output)
  assert.equal((await fetch(`${base}/public/media/${session.mediaId}`)).status, 404, 'Private image leaked')
  const draft = { title: 'Trống đồng', publicName: 'Trống Đông Sơn', artifactType: 'Đồ đồng', description: 'Di sản văn hóa Việt Nam', media: [{ mediaId: session.mediaId, caption: 'Mặt trống', altText: 'Hoa văn trên mặt trống đồng' }] }
  const revision = (await call(`/artifacts/${artifact.id}/revisions`, { cookie: editor.cookie, method: 'POST', status: 201, body: draft })).data
  const action = (id, name, cookie, expectedVersion, reason, status = 201) => call(`/revisions/${id}/${name}`, { method: 'POST', cookie, status, body: { expectedVersion, ...(reason ? { reason } : {}) } })
  await action(revision.id, 'submit', editor.cookie, 1)
  await call(`/revisions/${revision.id}`, { method: 'PATCH', cookie: editor.cookie, status: 409, body: { ...draft, expectedVersion: 2 } })
  await action(revision.id, 'approve', editor.cookie, 2, undefined, 403)
  await action(revision.id, 'reject', reviewer.cookie, 2, undefined, 400)
  await action(revision.id, 'approve', reviewer.cookie, 1, undefined, 409)
  await action(revision.id, 'approve', reviewer.cookie, 2)
  await action(revision.id, 'publish', reviewer.cookie, 3)
  assert.equal((await call('/public/artifacts?q=Trống')).data.length, 1)
  assert.equal((await call(`/public/artifacts/${artifact.id}`)).data.media[0].altText, draft.media[0].altText)
  assert.equal((await fetch(`${base}/public/media/${session.mediaId}`)).status, 200)
  const qr = (await call(`/artifacts/${artifact.id}/qr`, { method: 'POST', cookie: reviewer.cookie, status: 201 })).data
  assert.equal((await fetch(`${base}/public/qr/${qr.token}/image`)).headers.get('content-type').includes('image/svg+xml'), true)
  assert.equal((await call(`/public/qr/${qr.token}`)).data.title, draft.title)
  await action(revision.id, 'unpublish', reviewer.cookie, 4, 'Đóng trưng bày')
  assert.equal((await call(`/public/qr/${qr.token}`)).data.status, 'UNPUBLISHED')
  assert.equal((await fetch(`${base}/public/media/${session.mediaId}`)).status, 404)
  assert.equal((await call('/public/artifacts?q=Trống')).data.length, 0)
  await action(revision.id, 'publish', reviewer.cookie, 5, undefined, 409)
  const next = (await call(`/artifacts/${artifact.id}/revisions`, { cookie: editor.cookie, method: 'POST', status: 201, body: draft })).data
  await action(next.id, 'submit', editor.cookie, 1)
  await action(next.id, 'reject', reviewer.cookie, 2, 'Bổ sung mô tả')
  await call(`/revisions/${next.id}`, { method: 'PATCH', cookie: editor.cookie, body: { ...draft, expectedVersion: 3 } })
  await action(next.id, 'submit', editor.cookie, 4)
  await action(next.id, 'approve', reviewer.cookie, 5)
  await action(next.id, 'publish', reviewer.cookie, 6)
  assert.equal((await call(`/artifacts/${artifact.id}/qr`, { method: 'POST', cookie: reviewer.cookie, status: 201 })).data.token, qr.token)
  const replacement = (await call(`/artifacts/${artifact.id}/revisions`, { cookie: editor.cookie, method: 'POST', status: 201, body: { ...draft, title: 'Phiên bản thay thế' } })).data
  await action(replacement.id, 'submit', editor.cookie, 1)
  await action(replacement.id, 'approve', reviewer.cookie, 2)
  await action(replacement.id, 'publish', reviewer.cookie, 3)
  const afterReplace = (await call(`/artifacts/${artifact.id}/content`, { cookie: reviewer.cookie })).data
  assert.equal(afterReplace.revisions.find((item) => item.id === next.id).status, 'SUPERSEDED')
  assert.equal((await call(`/public/qr/${qr.token}`)).data.title, 'Phiên bản thay thế')
  assert.equal((await database.$queryRaw`SELECT count(*)::int count FROM publications WHERE artifact_id=${artifact.id}::uuid AND status='PUBLISHED'`)[0].count, 1)
  const racers = []
  for (const title of ['Concurrent A', 'Concurrent B']) {
    const created = (await call(`/artifacts/${artifact.id}/revisions`, { cookie: editor.cookie, method: 'POST', status: 201, body: { ...draft, title } })).data
    await action(created.id, 'submit', editor.cookie, 1)
    await action(created.id, 'approve', reviewer.cookie, 2)
    racers.push(created)
  }
  await Promise.all(racers.map((item) => action(item.id, 'publish', reviewer.cookie, 3)))
  assert.equal((await database.$queryRaw`SELECT count(*)::int count FROM publications WHERE artifact_id=${artifact.id}::uuid AND status='PUBLISHED'`)[0].count, 1)
  const additional = [
    { name:'radio.glb',mime:'model/gltf-binary',bytes:makeRadioGlb(),kind:'MODEL' },
    { name:'voice.wav',mime:'audio/wav',bytes:makeDemoWav(),kind:'AUDIO' },
    { name:'record.pdf',mime:'application/pdf',bytes:await makeDemoPdf(),kind:'PDF' },
    { name:'clip.mp4',mime:'video/mp4',bytes:await makeDemoVideo(input),kind:'VIDEO' },
  ]
  for(const file of additional){
    const upload=(await call(`/artifacts/${artifact.id}/media/upload-sessions`,{cookie:editor.cookie,method:'POST',status:201,body:{originalName:file.name,mimeType:file.mime,byteSize:file.bytes.length,checksumSha256:createHash('sha256').update(file.bytes).digest('hex')}})).data
    assert.equal((await fetch(upload.uploadUrl,{method:'PUT',body:file.bytes,headers:{'Content-Type':file.mime}})).status,200)
    await call(`/media/upload-sessions/${upload.id}/finalize`,{cookie:editor.cookie,method:'POST',status:201})
    file.id=upload.mediaId
  }
  let expanded
  for(let index=0;index<100;index++){
    expanded=(await call(`/artifacts/${artifact.id}/content`,{cookie:editor.cookie})).data
    if(additional.every(file=>expanded.media.find(item=>item.id===file.id)?.status==='READY'))break
    await pause(500)
  }
  for(const file of additional)assert.equal(expanded.media.find(item=>item.id===file.id)?.status,'READY',`${file.kind} rejected: ${JSON.stringify(expanded.media)}`)
  assert.equal((await call('/resources?kind=MODEL&status=READY',{cookie:editor.cookie})).data.items.length,1)
  await call(`/resources/${additional[0].id}`,{cookie:outsider.cookie,method:'PATCH',status:403,body:{expectedVersion:1,title:'Unauthorized'}})
  await call(`/resources/${additional[0].id}`,{cookie:editor.cookie,method:'PATCH',body:{expectedVersion:1,title:'Radio GLB',credit:'Museum CMS test',license:'Demo only'}})
  await call(`/resources/${additional[0].id}`,{cookie:editor.cookie,method:'PATCH',status:409,body:{expectedVersion:1,title:'Stale'}})
  const englishDraft={...draft,title:'Radio communication',publicName:'Field radio',description:'English exhibition record.',locale:'en',metadata:{period:'Kháng chiến',yearFrom:1954,yearTo:1975,location:'Việt Nam'},media:[...draft.media,...additional.map(file=>({mediaId:file.id,caption:file.kind,altText:`Demonstration ${file.kind}`}))]}
  const english=(await call(`/artifacts/${artifact.id}/revisions`,{cookie:editor.cookie,method:'POST',status:201,body:englishDraft})).data
  await action(english.id,'submit',editor.cookie,1);await action(english.id,'approve',reviewer.cookie,2);await action(english.id,'publish',reviewer.cookie,3)
  const englishPublic=(await call(`/public/artifacts/${artifact.id}?locale=en&channel=display`)).data
  assert.equal(englishPublic.title,'Radio communication');assert.equal(englishPublic.media.length,5)
  assert.equal((await call('/public/artifacts?locale=en&q=Radio&period='+encodeURIComponent('Kháng chiến')+'&yearFrom=1950&yearTo=1980')).data.length,1)
  assert.equal((await call('/public/artifacts?locale=en&yearFrom=1900&yearTo=1910')).data.length,0)
  for(const file of additional){
    const response=await fetch(`${base}/public/media/${file.id}`,{headers:{Range:'bytes=0-31'}})
    assert.equal(response.status,206);assert.equal((await response.arrayBuffer()).byteLength,32)
  }
  assert.equal((await fetch(`${base}/public/media/${additional[0].id}`,{headers:{Range:'bytes=999999999-'}})).status,416)
  await call(`/resources/${additional[0].id}`,{cookie:editor.cookie,method:'DELETE',status:409,body:{expectedVersion:2}})
  const linkedVideo=await database.mediaFile.create({data:{artifactId:artifact.id,uploadedBy:editor.id,objectKey:`external/test/${randomUUID()}`,originalName:'youtube-TnQYFiXX1Zg',declaredMime:'video/youtube',detectedMime:'video/youtube',byteSize:0,checksumSha256:'',kind:'VIDEO',status:'READY',title:'Documentary source fixture',credit:'VTV24',sourceUrl:'https://www.youtube.com/watch?v=TnQYFiXX1Zg',externalUrl:'https://www.youtube.com/watch?v=TnQYFiXX1Zg'}})
  assert.equal((await fetch(`${base}/public/media/${linkedVideo.id}`,{redirect:'manual'})).status,404)
  const collectionBody={code:name+'-story',title:'Câu chuyện hậu cần',titleEn:'Logistics story',description:'Giới thiệu hiện vật trong một chuyên đề.',descriptionEn:'An English exhibition story.',artifactIds:[artifact.id],mediaIds:[...additional.map(file=>file.id),linkedVideo.id]}
  const collection=(await call('/collections',{cookie:admin.cookie,method:'POST',status:201,body:collectionBody})).data
  assert.equal((await call('/public/collections')).data.length,0)
  const collectionAction=(name,expectedVersion,reason,status=201)=>call(`/collections/${collection.id}/${name}`,{cookie:reviewer.cookie,method:'POST',status,body:{expectedVersion,...(reason?{reason}:{})}})
  await call(`/collections/${collection.id}/submit`,{cookie:admin.cookie,method:'POST',status:201,body:{expectedVersion:1}})
  await collectionAction('approve',2);await collectionAction('publish',3)
  assert.equal((await call('/public/collections?locale=en')).data[0].title,'Logistics story')
  const publicStory=(await call('/public/collections?locale=en')).data[0]
  assert.equal(publicStory.media.length,5)
  assert.equal(publicStory.media.find(item=>item.id===linkedVideo.id).externalUrl,'https://www.youtube.com/watch?v=TnQYFiXX1Zg')
  const redirect=await fetch(`${base}/public/media/${linkedVideo.id}`,{redirect:'manual'})
  assert.equal(redirect.status,302);assert.equal(redirect.headers.get('location'),'https://www.youtube.com/watch?v=TnQYFiXX1Zg')
  assert.equal((await call(`/public/artifacts?locale=en&collectionId=${collection.id}`)).data.length,1)
  await call(`/collections/${collection.id}`,{cookie:admin.cookie,method:'PATCH',status:409,body:{...collectionBody,expectedVersion:4}})
  await action(english.id,'unpublish',reviewer.cookie,4,'Remove English edition')
  assert.equal((await fetch(`${base}/public/media/${additional[0].id}`)).status,200,'Published collection should retain its approved multimedia')
  await collectionAction('unpublish',4,undefined,400);await collectionAction('unpublish',4,'Kết thúc chuyên đề')
  assert.equal((await fetch(`${base}/public/media/${additional[0].id}`)).status,404,'Unpublished collection leaked private multimedia')
  assert.equal((await fetch(`${base}/public/media/${linkedVideo.id}`,{redirect:'manual'})).status,404)
  const csv=`accessionNumber,title,description,artifactType,period,yearFrom,yearTo,titleEn\n${name}-csv,Nhật ký,"Mô tả, có dấu phẩy",Tài liệu,Kháng chiến,1946,1954,Diary\n${name}-csv,Duplicate,Text,,,,,\n${name}-bad,,Missing title,,,,,\n`
  const preview=(await call('/imports/artifacts/preview',{cookie:editor.cookie,method:'POST',status:201,body:{csv}})).data
  assert.equal(preview.valid,1);assert.equal(preview.errors.length,2);assert.equal(preview.created,0)
  assert.equal((await call('/imports/artifacts/preview',{cookie:editor.cookie,method:'POST',status:201,body:{csv:`accessionNumber;title\n${name}-semicolon;Hồ sơ UTF-8\n`}})).data.valid,1)
  const imported=(await call('/imports/artifacts/commit',{cookie:editor.cookie,method:'POST',status:201,body:{csv}})).data
  assert.equal(imported.created,1);assert.equal(imported.errors.length,2)
  const again=(await call('/imports/artifacts/commit',{cookie:editor.cookie,method:'POST',status:201,body:{csv}})).data
  assert.equal(again.created,0)
  await call('/imports/artifacts/preview',{cookie:reviewer.cookie,method:'POST',status:403,body:{csv}})
  const inventory=(await call('/artifacts?period='+encodeURIComponent('Kháng chiến')+'&yearFrom=1940&yearTo=1960',{cookie:editor.cookie})).data
  assert.equal(inventory.items.length,1);assert.equal(inventory.items[0].metadata.yearFrom,1946)
  assert.ok(inventory.items[0].translations.some(item=>item.locale==='en'&&item.title==='Diary'))
  const report=(await call('/reports?days=7',{cookie:reviewer.cookie})).data
  assert.ok(report.totals.qr>=1);assert.ok(report.totals.display>=1);assert.ok(report.resourceKinds.some(item=>item.kind==='MODEL'&&item._count===1))
  await call('/reports?days=7',{cookie:outsider.cookie,status:403})
  const profile=(await call('/settings',{cookie:admin.cookie})).data
  await call('/settings',{cookie:editor.cookie,status:403})
  await call('/settings',{cookie:admin.cookie,method:'PATCH',body:{museumName:'Acceptance Museum',tagline:'History and military',introduction:'Verified public configuration',contactEmail:'museum@example.test',defaultLocale:'en',expectedVersion:profile.version}})
  assert.equal((await call('/public/settings')).data.defaultLocale,'en')
  assert.equal((await call('/public/settings')).data.museumName,'Acceptance Museum')
  await call('/settings',{cookie:admin.cookie,method:'PATCH',status:409,body:{museumName:'Stale',expectedVersion:profile.version}})
  console.log('PASS: IMAGE/VIDEO/AUDIO/PDF/GLB processing and range delivery, bilingual publication/filtering, reviewed collection stories/assets, CSV row errors/duplicates, resource ACL/versioning and usage reports.')
  await call(`/artifacts/${artifact.id}`, { method: 'DELETE', cookie: editor.cookie, status: 409, body: { expectedVersion: 1 } })
  await call(`/users/${editor.id}`, { method: 'PATCH', cookie: admin.cookie, body: { expectedVersion: 1, status: 'DISABLED', reason: 'Revoke acceptance fixture' } })
  await call('/auth/me', { cookie: editor.cookie, status: 401 })
  await call('/auth/logout', { cookie: reviewer.cookie, method: 'POST', status: 204 })
  await call('/auth/me', { cookie: reviewer.cookie, status: 401 })
  console.log('PASS: real upload → validate → draft → submit → review → publish → QR → unpublish; ownership, stale versions, locked drafts, private images, revoked sessions and stable QR.')
  if (process.argv.includes('--load')) {
    await database.$executeRaw`INSERT INTO artifacts(id,accession_number,created_by,assigned_to,updated_at)
      SELECT gen_random_uuid(),${name} || '_load_' || i,${editor.id}::uuid,${editor.id}::uuid,NOW() FROM generate_series(1,1000) i`
    await database.$executeRaw`INSERT INTO artifact_revisions(id,artifact_id,revision_number,title,public_name,description_text,artifact_type,created_by,status)
      SELECT gen_random_uuid(),id,1,'Hiện vật trưng bày ' || accession_number,'Di sản Việt Nam','Nội dung lịch sử văn hóa Việt Nam để kiểm thử tìm kiếm','Đồ đồng',${editor.id}::uuid,'PUBLISHED' FROM artifacts WHERE accession_number LIKE ${name + '_load_%'}`
    await database.$executeRaw`INSERT INTO publications(id,artifact_id,revision_id,published_by)
      SELECT gen_random_uuid(),artifact_id,id,${reviewer.id}::uuid FROM artifact_revisions WHERE title LIKE ${'Hiện vật trưng bày ' + name + '_load_%'}`
    const durations = []; let errors = 0
    const start = performance.now(); const duration = 300000
    await Promise.all(Array.from({ length: 20 }, async () => {
      while (performance.now() - start < duration) {
        const before = performance.now()
        try { const response = await fetch(`${base}/public/artifacts?q=${encodeURIComponent('văn hóa')}`); await response.arrayBuffer(); if (!response.ok) errors++ }
        catch { errors++ }
        durations.push(performance.now() - before)
        await pause(10)
      }
    }))
    durations.sort((a,b) => a-b)
    const p95 = durations[Math.floor(durations.length * .95)]
    console.log(JSON.stringify({ loadTest: { records: 1000, concurrency: 20, durationSeconds: Math.round((performance.now()-start)/1000), requests: durations.length, errors, p95Milliseconds: Math.round(p95), platform: platform(), cpu: cpus()[0]?.model, logicalCpus: cpus().length, ramGiB: Math.round(totalmem()/1024**3) } }))
    assert.equal(errors, 0); assert.ok(p95 <= 2000, 'Search p95 exceeds 2 seconds')
  }
} catch (error) {
  console.error(output)
  throw error
} finally {
  for (const child of children) {
    if (child.exitCode !== null) continue
    child.kill('SIGTERM')
    await Promise.race([once(child, 'exit'), pause(5000)])
    if (child.exitCode === null) child.kill('SIGKILL')
  }
  await database.$disconnect()
  await source.$executeRawUnsafe(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  await source.$disconnect()
  try {
    if (await minio.bucketExists(bucket)) {
      const objects = []
      for await (const object of minio.listObjectsV2(bucket, '', true)) if (object.name) objects.push(object.name)
      if (objects.length) await minio.removeObjects(bucket, objects)
      await minio.removeBucket(bucket)
    }
  } catch (error) { console.error('Test bucket cleanup:', error.message) }
}
