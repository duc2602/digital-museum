import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './lib/api'
import type { Artifact, Resource, User } from './lib/api'
import { MediaPreview } from './MediaPreview'

const resourceLabels: Record<string,string> = { IMAGE:'Hình ảnh',VIDEO:'Video',AUDIO:'Âm thanh',PDF:'Tài liệu PDF',MODEL:'Mô hình 3D' }

export function ResourcesPage({user}:{user:User}) {
  const [resources,setResources]=useState<Resource[]>([])
  const [artifacts,setArtifacts]=useState<Artifact[]>([])
  const [artifactId,setArtifactId]=useState('')
  const [query,setQuery]=useState('')
  const [kind,setKind]=useState('')
  const [status,setStatus]=useState('')
  const [offset,setOffset]=useState(0)
  const [hasMore,setHasMore]=useState(false)
  const [selected,setSelected]=useState<Resource|null>(null)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [videoUrl,setVideoUrl]=useState('')
  const requestId=useRef(0)
  const invalidateRequest=useCallback(()=>{requestId.current++},[])
  const load=useCallback(async()=>{
    const generation=++requestId.current
    const page=await api.resources.list({q:query,kind,status,artifactId,offset})
    if(generation!==requestId.current)return
    setResources(page.items);setHasMore(page.hasMore)
  },[query,kind,status,artifactId,offset])
  useEffect(()=>{
    let active=true
    const loadArtifacts=async()=>{const all:Artifact[]=[];let start=0;for(;;){const page=await api.artifacts.list({limit:100,offset:start});all.push(...page.items);if(!page.hasMore)break;start+=100}if(active)setArtifacts(all)}
    void loadArtifacts().catch((reason:unknown)=>setError(String(reason)))
    return()=>{active=false}
  },[])
  // Refresh the library after changing filters.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(()=>{void load().catch((reason:unknown)=>setError(String(reason)));return invalidateRequest},[load,invalidateRequest])
  const pending=resources.some((item)=>item.status==='UPLOADED')
  useEffect(()=>{if(!pending)return;const timer=window.setInterval(()=>void load().catch((reason:unknown)=>setError(String(reason))),2500);return()=>window.clearInterval(timer)},[pending,load])
  const canWrite=user.permissions.includes('media:write')
  const canEdit=selected?.assignedTo===user.id&&canWrite
  async function run(task:()=>Promise<unknown>){setBusy(true);setError('');try{await task();await load()}catch(reason){setError(reason instanceof Error?reason.message:'Thao tác thất bại.')}finally{setBusy(false)}}

  return <section>
    <div className="page-heading"><div><span className="eyebrow">THƯ VIỆN ĐA PHƯƠNG TIỆN</span><h1>Kho tài nguyên số</h1><p>Ảnh tư liệu, phim, thuyết minh, tài liệu và mô hình 3D liên kết với hiện vật.</p></div></div>
    {error&&<div className="alert error-alert" role="alert">{error}</div>}
    <div className="data-card content-card">
      <div className="library-filters">
        <label>Tìm tài nguyên<input value={query} maxLength={100} placeholder="Tên tệp, tiêu đề, mô tả…" onChange={(event)=>{setQuery(event.target.value);setOffset(0)}}/></label>
        <label>Loại tài nguyên<select aria-label="Loại tài nguyên" value={kind} onChange={(event)=>{setKind(event.target.value);setOffset(0)}}><option value="">Tất cả loại</option>{Object.entries(resourceLabels).map(([code,label])=><option key={code} value={code}>{label}</option>)}</select></label>
        <label>Trạng thái<select value={status} onChange={(event)=>{setStatus(event.target.value);setOffset(0)}}><option value="">Tất cả trạng thái</option><option value="READY">Sẵn sàng</option><option value="UPLOADED">Đang kiểm tra</option><option value="REJECTED">Bị từ chối</option></select></label>
        <label>Hiện vật liên kết<select value={artifactId} onChange={(event)=>{setArtifactId(event.target.value);setOffset(0)}}><option value="">Tất cả hiện vật</option>{artifacts.map((item)=><option key={item.id} value={item.id}>{item.accessionNumber} — {item.translations[0]?.title}</option>)}</select></label>
      </div>
      {canWrite&&<div className="upload-area"><h2>Thêm tài nguyên</h2><p>Chọn hiện vật được giao trước khi tải lên. JPG/PNG ≤10 MB · MP4/WebM ≤100 MB · MP3/WAV/OGG/PDF ≤25 MB · GLB ≤50 MB.</p><label className="button primary">{busy?'Đang tải…':'+ Tải tài nguyên'}<input className="sr-only" type="file" disabled={!artifactId||busy} accept=".jpg,.jpeg,.png,.mp4,.webm,.mp3,.wav,.ogg,.pdf,.glb" onChange={(event)=>{const file=event.target.files?.[0];if(file)void run(()=>api.content.upload(artifactId,file));event.target.value=''}}/></label></div>}
      {canWrite&&<form className="external-video-form" onSubmit={(event)=>{event.preventDefault();void run(async()=>{await api.resources.externalVideo(artifactId,videoUrl);setVideoUrl('')})}}><label htmlFor="external-video-url">Hoặc liên kết phim tư liệu từ YouTube</label><div className="content-actions"><input id="external-video-url" type="url" value={videoUrl} placeholder="https://www.youtube.com/watch?v=…" required maxLength={2000} onChange={(event)=>setVideoUrl(event.target.value)}/><button className="button secondary" disabled={!artifactId||busy||!videoUrl}>Thêm video từ kênh gốc</button></div><small>Chọn hiện vật được giao ở trên. Thông tin kênh/tác giả được lấy từ nguồn; video vẫn đi qua quy trình duyệt khi đưa vào phiên bản hoặc bộ sưu tập.</small></form>}
    </div>
    <div className="resource-library">{resources.map((resource)=><article key={resource.id} className="data-card resource-card">
      <div className="resource-card-head"><span className="tag">{resourceLabels[resource.kind]}</span><span>{resource.status==='READY'?'Sẵn sàng':resource.status==='REJECTED'?'Bị từ chối':'Đang kiểm tra'}</span></div>
      {resource.status==='READY'?<MediaPreview media={{url:resource.url,kind:resource.kind,title:resource.title,externalUrl:resource.externalUrl}}/>:<div className="resource-placeholder">{resource.rejectionReason??'Tệp đang được xác minh…'}</div>}
      <div className="resource-card-copy"><h2>{resource.title||resource.originalName}</h2><small>{resource.artifact.accessionNumber} · {resource.externalUrl?'Video nhúng từ kênh gốc':`${(resource.byteSize/1048576).toFixed(2)} MB`}{resource.durationSeconds?` · ${Math.round(resource.durationSeconds)} giây`:''}</small><p>{resource.description}</p><button className="button secondary" onClick={()=>setSelected(resource)}>Thông tin tài nguyên</button></div>
    </article>)}</div>
    {!resources.length&&<div className="table-state">Không có tài nguyên phù hợp.</div>}
    <div className="content-actions"><button className="button secondary" disabled={offset===0} onClick={()=>setOffset(Math.max(0,offset-100))}>Trang trước</button><button className="button secondary" disabled={!hasMore} onClick={()=>setOffset(offset+100)}>Trang sau</button></div>
    {selected&&<div className="modal-backdrop"><section className="modal-card" role="dialog" aria-modal="true" aria-labelledby="resource-title">
      <div className="modal-header"><h2 id="resource-title">Thông tin tài nguyên</h2><button className="close-button" onClick={()=>setSelected(null)} aria-label="Đóng">×</button></div>
      <form className="content-card" onSubmit={(event)=>{event.preventDefault();void run(async()=>{await api.resources.update(selected.id,{expectedVersion:selected.version,title:selected.title,description:selected.description,credit:selected.credit,license:selected.license,sourceUrl:selected.sourceUrl});setSelected(null)})}}>
        {error&&<div className="alert error-alert" role="alert">{error}</div>}
        {(['title','description','credit','license','sourceUrl']as const).map((key)=><label key={key}>{({title:'Tiêu đề',description:'Mô tả',credit:'Tác giả / đơn vị cung cấp',license:'Quyền sử dụng',sourceUrl:'URL nguồn tư liệu'})[key]}<input type={key==='sourceUrl'?'url':'text'} value={selected[key]} required={key==='title'} maxLength={key==='title'?300:key==='credit'?1000:key==='license'?200:2000} readOnly={!canEdit} onChange={(event)=>setSelected({...selected,[key]:event.target.value})}/></label>)}
        <p className="muted">Tệp gốc: {selected.originalName}</p>
        <div className="content-actions"><button type="button" className="button secondary" onClick={()=>setSelected(null)}>Đóng</button>{canEdit&&<><button className="button primary" disabled={busy}>Lưu thông tin</button><button className="button danger-ghost" type="button" disabled={busy||selected.status==='UPLOADED'} onClick={()=>{if(window.confirm('Xóa tài nguyên chưa được dùng trong phiên bản/bộ sưu tập?'))void run(async()=>{await api.resources.remove(selected.id,selected.version);setSelected(null)})}}>Xóa tài nguyên chưa sử dụng</button></>}</div>
      </form>
    </section></div>}
  </section>
}
