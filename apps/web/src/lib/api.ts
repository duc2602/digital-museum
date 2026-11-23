import createClient from 'openapi-fetch'
import type { components, paths } from '../generated/openapi'

export type User = components['schemas']['User']
export type AdminUser = components['schemas']['AdminUser']
export type AssignableRole = components['schemas']['AssignableRole']
export type Catalog = components['schemas']['Catalog']
export type Term = components['schemas']['Term']
export type Artifact = components['schemas']['Artifact']
export type ArtifactPage = components['schemas']['ArtifactPage']
export type ContentWorkspace = components['schemas']['ContentWorkspace']
export type DraftInput = components['schemas']['DraftInput']
export type ContentRevision = components['schemas']['ContentRevision']
export type PublicArtifact = components['schemas']['PublicArtifact']
export type Resource = components['schemas']['Resource']
export type MuseumMetadata = components['schemas']['MuseumMetadata']
export type MuseumCollection = components['schemas']['Collection']
export type CollectionInput = components['schemas']['CollectionInput']
export type ImportResult = components['schemas']['ImportResult']
export type UsageReport = components['schemas']['UsageReport']
export type MuseumProfile = components['schemas']['MuseumProfile']
export type PublicFilters = { locale?: 'vi' | 'en'; type?: string; period?: string; yearFrom?: number; yearTo?: number; collectionId?: string }

type ApiResult<T> = {
  data?: { data?: T; meta?: components['schemas']['Meta'] }
  error?: unknown
  response: Response
}

const client = createClient<paths>({
  baseUrl: '/api',
  credentials: 'include',
})

client.use({
  onRequest({ request }) {
    request.headers.set('X-Correlation-ID', crypto.randomUUID())
    return request
  },
})

export class ApiError extends Error {
  readonly status: number
  readonly code: components['schemas']['ApiErrorCode']
  readonly correlationId?: string

  constructor(
    message: string,
    status: number,
    code: components['schemas']['ApiErrorCode'] = 'REQUEST_ERROR',
    correlationId?: string,
  ) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.correlationId = correlationId
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function errorFrom(value: unknown, status: number): ApiError {
  if (isRecord(value) && isRecord(value.error)) {
    const error = value.error
    return new ApiError(
      typeof error.message === 'string' ? error.message : `Yêu cầu thất bại (${status})`,
      status,
      isApiErrorCode(error.code) ? error.code : 'REQUEST_ERROR',
      typeof error.correlationId === 'string' ? error.correlationId : undefined,
    )
  }
  return new ApiError(`Yêu cầu thất bại (${status})`, status)
}

function isApiErrorCode(value: unknown): value is components['schemas']['ApiErrorCode'] {
  return typeof value === 'string' && [
    'VALIDATION_ERROR',
    'UNAUTHORIZED',
    'FORBIDDEN',
    'NOT_FOUND',
    'CONFLICT',
    'CONCURRENCY_CONFLICT',
    'RATE_LIMITED',
    'REQUEST_ERROR',
    'INTERNAL_ERROR',
  ].includes(value)
}

async function unwrap<T>(pending: Promise<ApiResult<T>>): Promise<T> {
  const result = await pending
  if (!result.response.ok) throw errorFrom(result.error, result.response.status)
  if (!result.data || result.data.data === undefined) {
    throw new ApiError('Phản hồi API không đúng contract', result.response.status, 'REQUEST_ERROR')
  }
  return result.data.data
}

async function ensureSuccess(pending: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const result = await pending
  if (!result.response.ok) throw errorFrom(result.error, result.response.status)
}

export const api = {
  settings:{
    get:()=>unwrap(client.GET('/settings')),
    save:(profile:MuseumProfile)=>{const {version,...body}=profile;return unwrap(client.PATCH('/settings',{body:{...body,expectedVersion:version}}))},
  },
  resources: {
    externalVideo:(artifactId:string,url:string,title?:string,description?:string)=>unwrap(client.POST('/resources/external-video',{body:{artifactId,url,title,description}})),
    list: (query: { q?: string; kind?: string; status?: string; artifactId?: string; offset?: number }) => unwrap(client.GET('/resources', { params: { query } })),
    update: (id: string, body: components['schemas']['ResourceInput']) => unwrap(client.PATCH('/resources/{id}', { params: { path: { id } }, body })),
    remove:(id:string,expectedVersion:number)=>unwrap(client.DELETE('/resources/{id}',{params:{path:{id}},body:{expectedVersion}})),
  },
  collections: {
    list: () => unwrap(client.GET('/collections')),
    create: (body: CollectionInput) => unwrap(client.POST('/collections', { body })),
    update: (id: string, body: CollectionInput) => unwrap(client.PATCH('/collections/{id}', { params: { path: { id } }, body })),
    action: (id: string, action: string, expectedVersion: number, reason?: string) => unwrap(client.POST('/collections/{id}/{action}', { params: { path: { id, action } }, body: { expectedVersion, reason } })),
  },
  imports: {
    csv: (action: 'preview' | 'commit', csv: string) => unwrap(client.POST('/imports/artifacts/{action}', { params: { path: { action } }, body: { csv } })),
  },
  reports: (days: 7 | 30 | 90) => unwrap(client.GET('/reports', { params: { query: { days } } })),
  content: {
    assign: (artifactId: string, assignedTo: string, expectedVersion: number) => unwrap(client.PATCH('/artifacts/{artifactId}/assignment', { params: { path: { artifactId } }, body: { assignedTo, expectedVersion } })),
    workspace: (artifactId: string) => unwrap<ContentWorkspace>(client.GET('/artifacts/{artifactId}/content', { params: { path: { artifactId } } })),
    createDraft: (artifactId: string, body: DraftInput) => unwrap(client.POST('/artifacts/{artifactId}/revisions', { params: { path: { artifactId } }, body })),
    updateDraft: (revisionId: string, body: DraftInput) => unwrap(client.PATCH('/revisions/{revisionId}', { params: { path: { revisionId } }, body })),
    transition: (revisionId: string, action: 'submit' | 'withdraw' | 'approve' | 'reject' | 'publish' | 'unpublish', expectedVersion: number, reason?: string) => unwrap(client.POST('/revisions/{revisionId}/{action}', { params: { path: { revisionId, action } }, body: { expectedVersion, reason } })),
    qr: (artifactId: string) => unwrap(client.POST('/artifacts/{artifactId}/qr', { params: { path: { artifactId } } })),
    upload: async (artifactId: string, file: File) => {
      const mimeType = file.name.toLowerCase().endsWith('.glb') ? 'model/gltf-binary' : file.type === 'audio/x-wav' ? 'audio/wav' : file.type
      const limits: Record<string,number> = { 'image/jpeg': 10, 'image/png': 10, 'video/mp4': 100, 'video/webm': 100, 'audio/mpeg': 25, 'audio/wav': 25, 'audio/ogg': 25, 'application/pdf': 25, 'model/gltf-binary': 50 }
      if (!limits[mimeType] || file.size > limits[mimeType] * 1048576 || file.size === 0) throw new Error('Chọn JPG/PNG ≤10 MB; MP4/WebM ≤100 MB; MP3/WAV/OGG/PDF ≤25 MB; GLB ≤50 MB.')
      const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
      const checksumSha256 = Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('')
      const session = await unwrap(client.POST('/artifacts/{artifactId}/media/upload-sessions', { params: { path: { artifactId } }, body: { originalName: file.name, byteSize: file.size, mimeType, checksumSha256 } }))
      const upload = await fetch(session.uploadUrl, { method: 'PUT', body: file, headers: { 'Content-Type': mimeType } })
      if (!upload.ok) throw new Error('Không tải được ảnh lên kho lưu trữ.')
      return unwrap(client.POST('/media/upload-sessions/{sessionId}/finalize', { params: { path: { sessionId: session.id } } }))
    },
  },
  public: {
    settings:()=>unwrap(client.GET('/public/settings')),
    search: (q: string, filters: PublicFilters = {}) => unwrap(client.GET('/public/artifacts', { params: { query: { q, ...filters } } })),
    detail: (artifactId: string, locale: 'vi' | 'en' = 'vi', channel?: string) => unwrap(client.GET('/public/artifacts/{artifactId}', { params: { path: { artifactId }, query: { locale, channel } } })),
    qr: (token: string, locale: 'vi' | 'en' = 'vi') => unwrap(client.GET('/public/qr/{token}', { params: { path: { token }, query: { locale } } })),
    collections: (locale: 'vi' | 'en' = 'vi') => unwrap(client.GET('/public/collections', { params: { query: { locale } } })),
  },
  auth: {
    me: () => unwrap<User>(client.GET('/auth/me')),
    login: (body: components['schemas']['LoginRequest']) =>
      unwrap<User>(client.POST('/auth/login', { body })),
    logout: () => ensureSuccess(client.POST('/auth/logout')),
  },
  catalogs: {
    list: () => unwrap<Catalog[]>(client.GET('/catalogs')),
    create: (body: components['schemas']['CreateCatalogRequest']) =>
      unwrap<Catalog>(client.POST('/catalogs', { body })),
    terms: (catalogId: string) =>
      unwrap<Term[]>(client.GET('/catalogs/{catalogId}/terms', { params: { path: { catalogId } } })),
    createTerm: (catalogId: string, body: components['schemas']['CreateTermRequest']) =>
      unwrap<Term>(client.POST('/catalogs/{catalogId}/terms', { params: { path: { catalogId } }, body })),
  },
  terms: {
    update: (termId: string, body: components['schemas']['UpdateTermRequest']) =>
      unwrap<Term>(client.PATCH('/terms/{termId}', { params: { path: { termId } }, body })),
    archive: (termId: string, body: components['schemas']['VersionRequest']) =>
      unwrap<components['schemas']['ArchiveResult']>(
        client.DELETE('/terms/{termId}', { params: { path: { termId } }, body }),
      ),
  },
  artifacts: {
    list: (query: { search?: string; limit?: number; offset?: number; type?: string; period?: string; yearFrom?: number; yearTo?: number; collectionId?: string }) =>
      unwrap<ArtifactPage>(client.GET('/artifacts', { params: { query } })),
    get: (artifactId: string) =>
      unwrap<Artifact>(client.GET('/artifacts/{artifactId}', { params: { path: { artifactId } } })),
    create: (body: components['schemas']['CreateArtifactRequest']) =>
      unwrap<Artifact>(client.POST('/artifacts', { body })),
    update: (artifactId: string, body: components['schemas']['UpdateArtifactRequest']) =>
      unwrap<Artifact>(client.PATCH('/artifacts/{artifactId}', { params: { path: { artifactId } }, body })),
    archive: (artifactId: string, body: components['schemas']['VersionRequest']) =>
      unwrap<components['schemas']['ArchiveResult']>(
        client.DELETE('/artifacts/{artifactId}', { params: { path: { artifactId } }, body }),
      ),
  },
  users: {
    list: () => unwrap<AdminUser[]>(client.GET('/users')),
    roles: () => unwrap<AssignableRole[]>(client.GET('/users/roles')),
    create: (body: components['schemas']['CreateUserRequest']) =>
      unwrap<AdminUser>(client.POST('/users', { body })),
    update: (userId: string, body: components['schemas']['UpdateUserRequest']) =>
      unwrap<AdminUser>(client.PATCH('/users/{userId}', { params: { path: { userId } }, body })),
  },
}
