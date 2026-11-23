import { useId } from 'react'
import type { MuseumMetadata } from './lib/api'

const metadataLabels: Record<keyof MuseumMetadata, string> = { artifactType: 'Loại hiện vật', period: 'Giai đoạn lịch sử', yearFrom: 'Từ năm', yearTo: 'Đến năm', event: 'Chiến dịch / sự kiện', location: 'Địa điểm', material: 'Chất liệu', dimensions: 'Kích thước', provenance: 'Nguồn tiếp nhận / xuất xứ', historicalFigure: 'Nhân vật liên quan', unit: 'Đơn vị liên quan' }

export function MetadataFields({ value, onChange, hideType = false }: { value: MuseumMetadata; onChange: (metadata: MuseumMetadata) => void; hideType?: boolean }) {
  const prefix = useId()
  return <fieldset className="metadata-fields"><legend>Thông tin lịch sử – quân sự</legend><div className="metadata-grid">{(Object.keys(metadataLabels) as Array<keyof MuseumMetadata>).filter((key)=>!hideType||key!=='artifactType').map((key) => <label key={key} htmlFor={`${prefix}-${key}`}>{metadataLabels[key]}<input id={`${prefix}-${key}`} type={key.startsWith('year') ? 'number' : 'text'} min={key.startsWith('year') ? -10000 : undefined} max={key.startsWith('year') ? 2100 : undefined} maxLength={key === 'provenance' ? 2000 : 300} value={value[key] ?? ''} onChange={(event) => onChange({ ...value, [key]: event.target.value === '' ? undefined : key.startsWith('year') ? Number(event.target.value) : event.target.value })} /></label>)}</div></fieldset>
}

export function MetadataDisplay({ value }: { value?: MuseumMetadata }) {
  if (!value) return null
  return <dl className="metadata-display">{(Object.keys(metadataLabels) as Array<keyof MuseumMetadata>).filter((key) => value[key] !== undefined && value[key] !== '').map((key) => <div key={key}><dt>{metadataLabels[key]}</dt><dd>{value[key]}</dd></div>)}</dl>
}
