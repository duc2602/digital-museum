import { useCallback, useEffect, useState } from 'react'
import { api } from './lib/api'
import type { AdminUser, Artifact, ContentWorkspace, ContentRevision, DraftInput, User } from './lib/api'
import { MediaPreview } from './MediaPreview'
import { MetadataFields } from './MetadataFields'

const emptyDraft: DraftInput = { title: '', publicName: '', description: '', artifactType: '', media: [], locale: 'vi' }
const statusLabels: Record<string, string> = { DRAFT: 'Bản nháp', PENDING: 'Chờ duyệt', APPROVED: 'Đã duyệt', PUBLISHED: 'Đang công khai', UNPUBLISHED: 'Đã gỡ', SUPERSEDED: 'Đã thay thế' }
type Action = 'submit' | 'withdraw' | 'approve' | 'reject' | 'publish' | 'unpublish'

export function ContentPage({ user }: { user: User }) {
  const [artifacts, setArtifacts] = useState<Artifact[]>([])
  const [artifactId, setArtifactId] = useState('')
  const [workspace, setWorkspace] = useState<ContentWorkspace | null>(null)
  const [draft, setDraft] = useState<DraftInput>(emptyDraft)
  const [editing, setEditing] = useState<ContentRevision | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [qr, setQr] = useState<{ url: string; svgUrl: string } | null>(null)
  const [assignees, setAssignees] = useState<AdminUser[]>([])
  const [assignee, setAssignee] = useState('')
  const can = (permission: string) => user.permissions.includes(permission)
  const canEdit = workspace?.assignedTo === user.id && can('workflow:submit')

  useEffect(() => {
    let active = true
    const load = async () => {
      const all: Artifact[] = []
      let offset = 0
      for (;;) {
        const page = await api.artifacts.list({ limit: 100, offset })
        all.push(...page.items)
        if (!page.hasMore) break
        offset += 100
      }
      if (active) { setArtifacts(all); setArtifactId(all[0]?.id ?? '') }
    }
    void load().catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : 'Không tải được hồ sơ') })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (user.permissions.includes('user:manage')) void api.users.list().then(setAssignees).catch((reason: unknown) => setError(String(reason)))
  }, [user.permissions])

  const refresh = useCallback(async () => {
    if (!artifactId) return
    setWorkspace(await api.content.workspace(artifactId))
  }, [artifactId])
  useEffect(() => {
    let active = true
    if (artifactId) void api.content.workspace(artifactId).then((data) => { if (active) setWorkspace(data) }).catch((reason: unknown) => { if (active) setError(String(reason)) })
    return () => { active = false }
  }, [artifactId])
  const pending = workspace?.media.some((item) => item.status === 'UPLOADED')
  useEffect(() => {
    if (!pending) return
    const timer = window.setInterval(() => { void refresh().catch((reason: unknown) => setError(String(reason))) }, 2500)
    return () => window.clearInterval(timer)
  }, [pending, refresh])

  async function run(task: () => Promise<unknown>, message: string) {
    setBusy(true); setError(''); setNotice('')
    try { await task(); await refresh(); setNotice(message) }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'Thao tác thất bại') }
    finally { setBusy(false) }
  }
  function choose(id: string) {
    if (id === artifactId) return
    setArtifactId(id); setWorkspace(null); setEditing(null); setDraft(emptyDraft); setQr(null); setError(''); setNotice('')
  }
  function selectRevision(revision: ContentRevision, copy: boolean) {
    setEditing(copy ? null : revision)
    setDraft({ title: revision.title, publicName: revision.publicName, description: revision.description, artifactType: revision.artifactType, locale: revision.locale, metadata: revision.metadata, media: revision.media.map((image) => ({ mediaId: image.mediaId, caption: image.caption, altText: image.altText })) })
    setNotice(copy ? 'Đã sao chép vào biểu mẫu. Lưu để tạo bản nháp mới.' : 'Đang sửa bản nháp đã chọn.')
  }
  async function transition(revision: ContentRevision, action: Action) {
    let reason: string | undefined
    if (action === 'reject' || action === 'unpublish') {
      const answer = window.prompt('Nhập lý do (ít nhất 3 ký tự):')
      if (answer === null) return
      reason = answer
    }
    await run(() => api.content.transition(revision.id, action, revision.version, reason), 'Đã cập nhật trạng thái.')
  }

  return <section className="content-page">
    <div className="page-heading"><div><span className="eyebrow">BIÊN TẬP & XUẤT BẢN</span><h1>Nội dung hiện vật</h1><p>Biên tập nội dung Việt–Anh, liên kết tài nguyên và duyệt từng phiên bản độc lập.</p></div><a className="button secondary" href="/public" target="_blank" rel="noreferrer">Trang khách tham quan ↗</a></div>
    {error && <div role="alert" className="alert error-alert">{error}</div>}
    {notice && <div role="status" className="alert">{notice}</div>}
    <label className="content-selector" htmlFor="content-artifact">Hồ sơ hiện vật</label><select id="content-artifact" value={artifactId} onChange={(event) => choose(event.target.value)}><option value="">Chọn hồ sơ</option>{artifacts.map((artifact) => <option key={artifact.id} value={artifact.id}>{artifact.accessionNumber} — {artifact.translations[0]?.title}</option>)}</select>
    {!artifacts.length && <p>Chưa có hồ sơ. Hãy tạo hồ sơ hiện vật trước khi biên tập.</p>}
    {workspace && <>
      {can('user:manage') && <div className="data-card content-card"><h2>Phân công biên tập</h2><p>Người phụ trách hiện tại: {assignees.find((item) => item.id === workspace.assignedTo)?.displayName ?? workspace.assignedTo}</p><label className="content-selector">Người phụ trách mới<select value={assignee} onChange={(event) => setAssignee(event.target.value)}><option value="">Chọn cán bộ có quyền biên tập</option>{assignees.filter((item) => item.status === 'ACTIVE').map((item) => <option key={item.id} value={item.id}>{item.displayName} — {item.email}</option>)}</select></label><button className="button secondary" disabled={busy || !assignee} onClick={() => void run(() => api.content.assign(artifactId, assignee, workspace.artifactVersion), 'Đã cập nhật phân công.')}>Giao hồ sơ</button></div>}
      <div className="content-grid">
        <article className="data-card content-card"><h2>Tài nguyên hiện vật</h2><p>JPG/PNG ≤10 MB; MP4/WebM ≤100 MB; MP3/WAV/OGG/PDF ≤25 MB; GLB ≤50 MB. Tệp chỉ dùng được sau khi kiểm tra thành công.</p>
          {canEdit && can('media:write') && <label className="button secondary">{busy ? 'Đang tải…' : '+ Tải tài nguyên'}<input className="sr-only" type="file" accept=".jpg,.jpeg,.png,.mp4,.webm,.mp3,.wav,.ogg,.pdf,.glb" disabled={busy} onChange={(event) => { const file = event.target.files?.[0]; if (file) void run(() => api.content.upload(artifactId, file), 'Tài nguyên đang được kiểm tra.'); event.target.value = '' }} /></label>}
          <div className="content-media-list">{workspace.media.map((media) => <div key={media.id}>{media.status === 'READY' && <MediaPreview media={{url:`/api/media/${media.id}/preview`,kind:media.kind,title:media.title||media.originalName,externalUrl:media.externalUrl}} />}<p>{media.originalName}<small className="media-state">{media.status === 'READY' ? 'Sẵn sàng' : media.status === 'REJECTED' ? 'Bị từ chối' : 'Đang kiểm tra'}</small>{media.rejectionReason && <small>{media.rejectionReason}</small>}</p></div>)}</div>
        </article>
        <article className="data-card content-card"><h2>{editing ? `Sửa bản nháp #${editing.revisionNumber}` : 'Soạn bản nháp mới'}</h2>
          {!canEdit ? <p>Chỉ biên tập viên được phân công được phép sửa hoặc tải tệp. Bạn vẫn có thể xem và duyệt/xuất bản theo quyền.</p> : <form onSubmit={(event) => { event.preventDefault(); void run(async () => { const body={...draft,metadata:draft.metadata??workspace.metadata}; if (editing) await api.content.updateDraft(editing.id, { ...body, expectedVersion: editing.version }); else await api.content.createDraft(artifactId, body); setEditing(null); setDraft(emptyDraft) }, 'Đã lưu bản nháp.') }}>
            <label>Ngôn ngữ nội dung<select value={draft.locale??'vi'} onChange={(event)=>setDraft({...draft,locale:event.target.value as 'vi'|'en'})}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
            <label>Tiêu đề<input value={draft.title} maxLength={300} onChange={(event) => setDraft({ ...draft, title: event.target.value })} /></label>
            <label>Tên công khai<input value={draft.publicName} maxLength={300} onChange={(event) => setDraft({ ...draft, publicName: event.target.value })} /></label>
            <label>Loại hiện vật<input value={draft.artifactType} maxLength={200} onChange={(event) => setDraft({ ...draft, artifactType: event.target.value })} /></label>
            <label>Nội dung<textarea rows={6} maxLength={20000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
            <MetadataFields hideType value={draft.metadata??workspace.metadata??{}} onChange={(metadata)=>setDraft({...draft,metadata})}/>
            <fieldset><legend>Tài nguyên, chú thích và thứ tự</legend>{workspace.media.filter((media) => media.status === 'READY').map((media) => <label className="checkbox-label" key={media.id}><input type="checkbox" checked={draft.media.some((image) => image.mediaId === media.id)} onChange={(event) => setDraft({ ...draft, media: event.target.checked ? [...draft.media, { mediaId: media.id, caption: '', altText: '' }] : draft.media.filter((image) => image.mediaId !== media.id) })} />{media.originalName}</label>)}
              {draft.media.map((image, index) => <div className="draft-image" key={image.mediaId}><strong>Ảnh {index + 1}</strong><label>Alt text<input value={image.altText} maxLength={1000} onChange={(event) => setDraft({ ...draft, media: draft.media.map((item) => item.mediaId === image.mediaId ? { ...item, altText: event.target.value } : item) })} /></label><label>Chú thích<input value={image.caption} maxLength={1000} onChange={(event) => setDraft({ ...draft, media: draft.media.map((item) => item.mediaId === image.mediaId ? { ...item, caption: event.target.value } : item) })} /></label><button type="button" className="text-button" disabled={index === 0} onClick={() => { const images = [...draft.media]; [images[index - 1], images[index]] = [images[index], images[index - 1]]; setDraft({ ...draft, media: images }) }}>↑ Lên trên</button></div>)}
            </fieldset><div className="content-actions"><button className="button primary" disabled={busy}>Lưu nháp</button><button className="button secondary" type="button" onClick={() => { setEditing(null); setDraft(emptyDraft) }}>Soạn mới</button></div>
          </form>}
        </article>
      </div>
      <article className="data-card content-card"><h2>Phiên bản & lịch sử duyệt</h2>{workspace.revisions.length === 0 && <p>Chưa có phiên bản nội dung.</p>}{workspace.revisions.map((revision) => <article className="revision-card" key={revision.id}><h3>#{revision.revisionNumber} — {revision.title || 'Chưa có tiêu đề'} <span className="tag">{revision.locale==='en'?'EN':'VI'}</span> <span className="tag">{statusLabels[revision.status] ?? revision.status}</span></h3><p>{revision.description}</p><div className="content-actions">
        {canEdit && <button className="button secondary" disabled={busy} onClick={() => selectRevision(revision, revision.status !== 'DRAFT')}>{revision.status === 'DRAFT' ? 'Sửa nháp' : 'Khôi phục / sao chép thành nháp mới'}</button>}
        {canEdit && revision.status === 'DRAFT' && <button className="button primary" disabled={busy} onClick={() => void transition(revision, 'submit')}>Gửi duyệt</button>}
        {canEdit && revision.status === 'PENDING' && <button className="button secondary" disabled={busy} onClick={() => void transition(revision, 'withdraw')}>Rút yêu cầu</button>}
        {can('workflow:review') && revision.createdBy !== user.id && revision.status === 'PENDING' && <><button className="button primary" disabled={busy} onClick={() => void transition(revision, 'approve')}>Chấp thuận</button><button className="button secondary" disabled={busy} onClick={() => void transition(revision, 'reject')}>Trả lại</button></>}
        {can('publication:write') && revision.status === 'APPROVED' && <button className="button primary" disabled={busy} onClick={() => void transition(revision, 'publish')}>Xuất bản</button>}
        {can('publication:write') && revision.status === 'PUBLISHED' && <button className="button secondary" disabled={busy} onClick={() => void transition(revision, 'unpublish')}>Gỡ xuất bản</button>}
      </div><RevisionDiff revision={revision} previous={workspace.revisions.find((item)=>item.locale===revision.locale&&item.revisionNumber<revision.revisionNumber)}/><details><summary>Lịch sử workflow</summary><ol>{revision.events.map((event) => <li key={event.id}>{new Date(event.occurredAt).toLocaleString('vi-VN')} · {event.actor} · {statusLabels[event.toStatus]}{event.reason && ` — ${event.reason}`}</li>)}</ol></details></article>)}</article>
      {can('publication:write') && <article className="data-card content-card"><h2>QR ổn định</h2><button className="button primary" disabled={busy} onClick={() => void run(async () => setQr(await api.content.qr(artifactId)), 'QR giữ nguyên URL khi thay phiên bản hoặc gỡ nội dung.')}>Cấp / xem QR</button>{qr && <div className="qr-result"><img src={qr.svgUrl} alt="QR mở trang hiện vật công khai" /><a href={qr.url} target="_blank" rel="noreferrer">{qr.url}</a><a className="button secondary" href={qr.svgUrl} download>Tải QR SVG</a></div>}</article>}
    </>}
  </section>
}

function RevisionDiff({revision,previous}:{revision:ContentRevision;previous?:ContentRevision}) {
  if(!previous)return null
  const fields=['title','publicName','description','artifactType','metadata','media'] as const
  const changed=fields.filter((key)=>JSON.stringify(revision[key])!==JSON.stringify(previous[key]))
  return <details><summary>So sánh với bản #{previous.revisionNumber} ({changed.length} mục thay đổi)</summary>{changed.length?<div className="table-wrap"><table><thead><tr><th>TRƯỜNG</th><th>BẢN TRƯỚC</th><th>BẢN NÀY</th></tr></thead><tbody>{changed.map((key)=><tr key={key}><td>{key}</td><td className="diff-value">{typeof previous[key]==='string'?String(previous[key]):JSON.stringify(previous[key],null,2)}</td><td className="diff-value">{typeof revision[key]==='string'?String(revision[key]):JSON.stringify(revision[key],null,2)}</td></tr>)}</tbody></table></div>:<p>Nội dung không thay đổi.</p>}</details>
}
