import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api } from './lib/api'
import type { MuseumProfile } from './lib/api'

export function SettingsPage() {
  const [profile,setProfile]=useState<MuseumProfile|null>(null)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  useEffect(()=>{
    let active=true
    void api.settings.get().then((data)=>{if(active)setProfile(data)}).catch((reason:unknown)=>setError(String(reason)))
    return()=>{active=false}
  },[])
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if(!profile)return
    setBusy(true);setError('');setNotice('')
    try {
      setProfile(await api.settings.save(profile))
      setNotice('Đã lưu cấu hình. Mở lại trang khách tham quan để xem thay đổi.')
    } catch(reason) { setError(String(reason)) }
    finally { setBusy(false) }
  }
  return <section>
    <div className="page-heading"><div><span className="eyebrow">QUẢN TRỊ HỆ THỐNG</span><h1>Cấu hình bảo tàng</h1><p>Tên bảo tàng, giới thiệu và ngôn ngữ mặc định của cổng công khai.</p></div></div>
    {error&&<div className="alert error-alert" role="alert">{error}</div>}
    {notice&&<div className="alert" role="status">{notice}</div>}
    {profile&&<form className="data-card content-card" onSubmit={(event)=>void save(event)}>
      <label>Tên bảo tàng<input value={profile.museumName} maxLength={120} required onChange={(event)=>setProfile({...profile,museumName:event.target.value})}/></label>
      <label>Dòng giới thiệu ngắn<input value={profile.tagline} maxLength={200} onChange={(event)=>setProfile({...profile,tagline:event.target.value})}/></label>
      <label>Giới thiệu cổng công khai<textarea rows={5} maxLength={2000} value={profile.introduction} onChange={(event)=>setProfile({...profile,introduction:event.target.value})}/></label>
      <label>Email liên hệ<input type="email" maxLength={320} value={profile.contactEmail} onChange={(event)=>setProfile({...profile,contactEmail:event.target.value})}/></label>
      <label>Ngôn ngữ mặc định<select value={profile.defaultLocale} onChange={(event)=>setProfile({...profile,defaultLocale:event.target.value as 'vi'|'en'})}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
      <div className="content-actions"><button className="button primary" disabled={busy}>Lưu cấu hình</button><a className="button secondary" href="/public" target="_blank" rel="noreferrer">Xem trang công khai</a></div>
    </form>}
  </section>
}
