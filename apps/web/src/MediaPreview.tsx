import { createElement, useEffect, useState } from 'react'

type Media = { url: string; kind?: string; altText?: string; title?: string; caption?: string; credit?: string; license?: string; sourceUrl?: string; externalUrl?: string|null }

function ModelPreview({ url, alt }: { url: string; alt: string }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => { let active = true; void import('@google/model-viewer').then(() => { if (active) setReady(true) }).catch(() => { if (active) setError(true) }); return () => { active = false } }, [])
  if (error) return <a href={url}>Tải mô hình GLB</a>
  if (!ready) return <p role="status">Đang tải trình xem 3D…</p>
  return <div className="model-preview">{createElement('model-viewer', { src: url, alt, 'camera-controls': true, 'touch-action': 'pan-y', 'interaction-prompt': 'auto', style: { width: '100%', height: '320px', background: '#edf1e8', borderRadius: '12px' } })}<small>Kéo để xoay · Cuộn/chụm để phóng to · <a href={url} download>Tải GLB</a></small></div>
}

export function MediaPreview({ media }: { media: Media }) {
  const pauseOthers = (current: HTMLMediaElement) => { document.querySelectorAll<HTMLMediaElement>('audio,video').forEach((element) => { if (element !== current) element.pause() }) }
  const videoId=media.externalUrl? /^https:\/\/www\.youtube\.com\/watch\?v=([A-Za-z0-9_-]{11})$/.exec(media.externalUrl)?.[1]:undefined
  return <figure className={`resource-preview resource-${(media.kind ?? 'IMAGE').toLowerCase()}`}>
    {videoId?<div className="documentary-player"><iframe src={`https://www.youtube-nocookie.com/embed/${videoId}?rel=0`} title={media.title||media.altText||'Phim tư liệu lịch sử'} loading="lazy" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/><a href={media.externalUrl??undefined} target="_blank" rel="noreferrer">Xem trên kênh gốc YouTube ↗</a></div>:media.kind === 'VIDEO' ? <video src={media.url} controls playsInline preload="metadata" aria-label={media.altText || media.title || 'Video tư liệu'} onPlay={(event) => pauseOthers(event.currentTarget)} />
      : media.kind === 'AUDIO' ? <div className="audio-preview"><span aria-hidden="true">♫</span>{media.title&&<strong>{media.title}</strong>}<audio src={media.url} controls preload="metadata" aria-label={media.altText || media.title || 'Âm thanh thuyết minh'} onPlay={(event) => pauseOthers(event.currentTarget)} /></div>
      : media.kind === 'MODEL' ? <ModelPreview url={media.url} alt={media.altText || media.title || 'Mô hình 3D hiện vật'} />
      : media.kind === 'PDF' ? <a className="pdf-preview" href={media.url} target="_blank" rel="noreferrer"><span aria-hidden="true">PDF</span>Xem / tải tài liệu PDF ↗</a>
      : <img src={media.url} alt={media.altText || media.title || 'Ảnh hiện vật'} loading="lazy" />}
    {(media.caption || media.credit || media.license || media.sourceUrl) && <figcaption>{media.caption && <p>{media.caption}</p>}{media.credit && <small>Tác giả/nguồn: {media.credit}</small>}{media.license && <small>Quyền sử dụng: {media.license}</small>}{media.sourceUrl && <a href={media.sourceUrl} target="_blank" rel="noreferrer">Nguồn tư liệu ↗</a>}</figcaption>}
  </figure>
}
