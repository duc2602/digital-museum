import { useEffect, useState } from 'react'
import { api } from './lib/api'
import type { MuseumProfile, PublicArtifact, PublicFilters } from './lib/api'
import { MediaPreview } from './MediaPreview'
import { MetadataDisplay } from './MetadataFields'

const route=window.location.pathname.split('/').filter(Boolean)
const isDisplay=route[0]==='display'
const isDetail=route.length>1
type PublicCollection=Awaited<ReturnType<typeof api.public.collections>>[number]

export function PublicPage() {
  const [profile,setProfile]=useState<MuseumProfile>({museumName:'LỊCH SỬ VIỆT NAM',tagline:'BẢO TÀNG LỊCH SỬ / QUÂN SỰ',introduction:'Khám phá lịch sử Việt Nam qua hiện vật, tư liệu và những câu chuyện quân sự.',contactEmail:'',defaultLocale:'vi',version:1})
  const [locale,setLocale]=useState<'vi'|'en'>(new URLSearchParams(window.location.search).get('lang')==='en'?'en':'vi')
  const [query,setQuery]=useState('')
  const [filters,setFilters]=useState({type:'',period:'',yearFrom:'',yearTo:'',collectionId:new URLSearchParams(window.location.search).get('collection')??''})
  const [items,setItems]=useState<PublicArtifact[]>([])
  const [collections,setCollections]=useState<PublicCollection[]>([])
  const [detail,setDetail]=useState<PublicArtifact|null>(null)
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const [loading,setLoading]=useState(true)
  const [slide,setSlide]=useState(0)
  const [slideshow,setSlideshow]=useState(false)
  const en=locale==='en'
  const searchFilters:PublicFilters={locale,type:filters.type||undefined,period:filters.period||undefined,yearFrom:filters.yearFrom?Number(filters.yearFrom):undefined,yearTo:filters.yearTo?Number(filters.yearTo):undefined,collectionId:filters.collectionId||undefined}
  useEffect(()=>{let active=true;void api.public.settings().then((data)=>{if(active){setProfile(data);if(!new URLSearchParams(window.location.search).has('lang'))setLocale(data.defaultLocale)}}).catch(()=>undefined);return()=>{active=false}},[])

  useEffect(()=>{
    let active=true
    const load=async()=>{
      const groups=await api.public.collections(locale)
      if(active)setCollections(groups)
      if(isDetail){
        const data=route[0]==='qr'?await api.public.qr(route[1],locale):await api.public.detail(route[1],locale,isDisplay?'display':undefined)
        if(active){if('message'in data){setMessage(en?'This content is not currently available in the selected language.':data.message);setDetail(null)}else{setDetail(data);setMessage('');setSlide(0)}}
      }else{const data=await api.public.search('',{locale,collectionId:new URLSearchParams(window.location.search).get('collection')??undefined});if(active)setItems(data)}
    }
    void load().catch((reason:unknown)=>{if(active)setError(reason instanceof Error?reason.message:'Không thể tải nội dung.')}).finally(()=>{if(active)setLoading(false)})
    return()=>{active=false}
  },[locale,en])
  const images=detail?.media?.filter((media)=>!media.kind||media.kind==='IMAGE')??[]
  useEffect(()=>{if(!isDisplay||!slideshow||images.length<2)return;const timer=window.setInterval(()=>setSlide((current)=>(current+1)%images.length),8000);return()=>window.clearInterval(timer)},[slideshow,images.length])
  async function search(){setLoading(true);setError('');try{setItems(await api.public.search(query,searchFilters))}catch(reason){setError(reason instanceof Error?reason.message:'Tìm kiếm thất bại.')}finally{setLoading(false)}}
  function language(next:'vi'|'en'){setLoading(true);setError('');setLocale(next);const url=new URL(window.location.href);url.searchParams.set('lang',next);window.history.replaceState(null,'',url)}
  const selectedCollection=collections.find((item)=>item.id===filters.collectionId)

  return <div className={`visitor-shell${isDisplay?' exhibition-mode':''}`}><header className="visitor-header"><a href={`${isDisplay?'/display':'/public'}?lang=${locale}`} className="brand"><span className="brand-mark">M</span><span><strong>{profile.museumName}</strong><small>{profile.tagline}</small></span></a><div className="content-actions"><label className="language-picker"><span className="sr-only">{en?'Language':'Ngôn ngữ'}</span><select value={locale} onChange={(event)=>language(event.target.value as 'vi'|'en')}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>{isDisplay?<button className="button secondary" onClick={()=>{if(document.fullscreenElement)void document.exitFullscreen();else void document.documentElement.requestFullscreen().catch(()=>setError(en?'Fullscreen is not available.':'Thiết bị không hỗ trợ toàn màn hình.'))}}>{en?'Fullscreen':'Toàn màn hình'}</button>:<a href="/">{en?'Staff sign in':'Đăng nhập cán bộ'}</a>}</div></header><main className="visitor-main">
    {!isDetail&&!en&&profile.introduction&&<p className="museum-introduction">{profile.introduction}</p>}
    {profile.contactEmail&&<p className="museum-contact"><a href={`mailto:${profile.contactEmail}`}>{en?'Contact':'Liên hệ'}: {profile.contactEmail}</a></p>}
    {!isDetail&&!filters.collectionId&&collections.some((item)=>item.code.startsWith('COL-VN-CAMPAIGN'))&&<section className="history-hub"><span className="eyebrow">{en?'DOCUMENTARIES & NARRATED EXHIBITIONS':'PHIM TƯ LIỆU & THUYẾT MINH'}</span><h2>{en?'Explore Vietnam’s wartime history':'Khám phá các cuộc kháng chiến và chiến dịch lịch sử'}</h2><p>{en?'Choose an overview or campaign for introductions, timelines, narrated summaries and original-channel documentaries.':'Chọn một giai đoạn hoặc chiến dịch để đọc bối cảnh, theo dõi mốc thời gian, nghe giới thiệu và xem phim từ kênh phát hành gốc.'}</p><div className="history-chapters">{collections.filter((item)=>item.code.startsWith('COL-VN-WAR')).map((item)=><a key={item.id} href={`/public?collection=${item.id}&lang=${locale}`}><small>{en?'OVERVIEW':'CHUYÊN ĐỀ TỔNG QUAN'}</small><h3>{item.title}</h3><span>{en?'Explore →':'Khám phá →'}</span></a>)}</div><nav className="history-topic-links" aria-label={en?'Campaign exhibitions':'Các chuyên đề chiến dịch'}>{collections.filter((item)=>item.code.startsWith('COL-VN-CAMPAIGN')).map((item)=><a key={item.id} href={`/public?collection=${item.id}&lang=${locale}`}>{item.title} →</a>)}</nav></section>}
    {error&&<div className="alert error-alert" role="alert">{error}</div>}
    {message&&<section className="visitor-message" role="status"><h1>{en?'Content unavailable':'Nội dung chưa công khai'}</h1><p>{message}</p><a href={`/public?lang=${locale}`}>{en?'Explore other objects':'Khám phá hiện vật khác'}</a></section>}
    {loading?<p role="status">{en?'Loading…':'Đang tải nội dung…'}</p>:detail?<article className="visitor-detail"><a href={`${isDisplay?'/display':'/public'}?lang=${locale}`}>← {en?'Back to collection':'Trở về bộ sưu tập'}</a><span className="eyebrow">{detail.artifactType}</span><h1>{detail.title}</h1><h2>{detail.publicName}</h2>
      {isDisplay?<><div className="exhibition-stage">{images[slide]&&<MediaPreview media={images[slide]}/>}</div>{images.length>1&&<div className="content-actions"><button className="button secondary" onClick={()=>setSlide((slide-1+images.length)%images.length)}>←</button><button className="button primary" onClick={()=>setSlideshow(!slideshow)}>{slideshow?(en?'Pause slideshow':'Dừng trình chiếu'):(en?'Start slideshow':'Bắt đầu trình chiếu')}</button><button className="button secondary" onClick={()=>setSlide((slide+1)%images.length)}>→</button></div>}{detail.media?.filter((media)=>media.kind&&media.kind!=='IMAGE').map((media)=><MediaPreview key={media.id} media={media}/>)}</>:<div className="visitor-gallery">{detail.media?.map((media)=><MediaPreview key={media.id} media={media}/>)}</div>}
      <div className="visitor-prose">{detail.description}</div><MetadataDisplay value={detail.metadata}/>{!isDisplay&&<a className="button secondary" href={`/display/${detail.artifactId}?lang=${locale}`}>{en?'Open exhibition mode':'Mở chế độ trưng bày'}</a>}
    </article>:!isDetail&&<><div className="visitor-hero"><span className="eyebrow">{en?'EXPLORE THE COLLECTION':'KHÁM PHÁ BỘ SƯU TẬP'}</span><h1>{en?'Stories from Vietnam’s history':'Những câu chuyện từ di sản'}</h1><p>{en?'Discover Vietnamese history through objects, archives and military heritage.':'Khám phá lịch sử Việt Nam qua hiện vật, tư liệu và những câu chuyện quân sự.'}</p><form onSubmit={(event)=>{event.preventDefault();void search()}}><div className="visitor-search"><label className="sr-only" htmlFor="visitor-query">{en?'Object name or keyword':'Tên hoặc từ khóa hiện vật'}</label><input id="visitor-query" value={query} maxLength={100} placeholder={en?'Find objects, stories…':'Tìm tên, câu chuyện hiện vật…'} onChange={(event)=>setQuery(event.target.value)}/><button className="button primary">{en?'Search':'Tìm kiếm'}</button></div><div className="library-filters public-filters"><label>{en?'Object type':'Loại hiện vật'}<input value={filters.type} onChange={(event)=>setFilters({...filters,type:event.target.value})}/></label><label>{en?'Historical period':'Giai đoạn lịch sử'}<input value={filters.period} onChange={(event)=>setFilters({...filters,period:event.target.value})}/></label><label>{en?'From year':'Từ năm'}<input type="number" min={-10000} max={2100} value={filters.yearFrom} onChange={(event)=>setFilters({...filters,yearFrom:event.target.value})}/></label><label>{en?'To year':'Đến năm'}<input type="number" min={-10000} max={2100} value={filters.yearTo} onChange={(event)=>setFilters({...filters,yearTo:event.target.value})}/></label><label>{en?'Collection':'Bộ sưu tập'}<select value={filters.collectionId} onChange={(event)=>setFilters({...filters,collectionId:event.target.value})}><option value="">{en?'All collections':'Tất cả bộ sưu tập'}</option>{collections.map((item)=><option key={item.id} value={item.id}>{item.title}</option>)}</select></label></div></form></div>
      {selectedCollection&&<article className="collection-intro"><span className="eyebrow">{selectedCollection.code}</span><h2>{selectedCollection.title}</h2><p>{selectedCollection.description}</p><div className="visitor-gallery">{selectedCollection.media?.map((media)=><MediaPreview key={media.id} media={media}/>)}</div></article>}
      <div className="visitor-results" aria-live="polite">{items.length===0?<p>{en?'No matching objects. Try another keyword or filter.':'Không tìm thấy hiện vật phù hợp. Hãy thử từ khóa khác.'}</p>:items.map((item)=><article className="data-card visitor-object" key={item.artifactId}>{item.coverUrl&&<a href={`${isDisplay?'/display':'/public'}/${item.artifactId}?lang=${locale}`}><img className="visitor-cover" src={item.coverUrl} alt={item.publicName} loading="lazy"/></a>}<div className="content-card"><span className="eyebrow">{item.artifactType}</span><h2><a href={`${isDisplay?'/display':'/public'}/${item.artifactId}?lang=${locale}`}>{item.title}</a></h2><p>{item.description.slice(0,230)}{item.description.length>230&&'…'}</p><a className="button secondary" href={`${isDisplay?'/display':'/public'}/${item.artifactId}?lang=${locale}`}>{en?'Explore object →':'Khám phá hiện vật →'}</a></div></article>)}</div>
      {!filters.collectionId&&collections.length>0&&<section className="collection-intro"><h2>{en?'Exhibition stories':'Câu chuyện trưng bày'}</h2><div className="visitor-results">{collections.map((item)=><a className="data-card content-card" key={item.id} href={`/public?collection=${item.id}&lang=${locale}`}><h3>{item.title}</h3><p>{item.description.slice(0,180)}</p></a>)}</div></section>}
    </>}
  </main><footer className="visitor-footer">Museum Digital · {en?'Preserving and sharing Vietnamese history':'Gìn giữ và chia sẻ lịch sử Việt Nam'}</footer></div>
}
