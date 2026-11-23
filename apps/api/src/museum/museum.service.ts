import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { randomUUID } from 'node:crypto';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { PrismaService } from '../database/prisma.service.js';
import { asRequestBody, assertAllowedKeys, optionalString, optionalUuidArray, requiredString, requiredUuid, requiredVersion } from '../common/request-validation.js';
import { localeOf, parseMetadata } from '../common/museum-metadata.js';
import { youtubeId } from './youtube.js';

@Injectable()
export class MuseumService {
  constructor(private readonly prisma: PrismaService) {}

  async settings(){
    const row=await this.prisma.systemSetting.findUnique({where:{scope_key:{scope:'museum',key:'public_profile'}}});
    const value=row?.value&&typeof row.value==='object'&&!Array.isArray(row.value)?row.value:{};
    return {museumName:typeof value.museumName==='string'?value.museumName:'LỊCH SỬ VIỆT NAM',tagline:typeof value.tagline==='string'?value.tagline:'BẢO TÀNG LỊCH SỬ / QUÂN SỰ',introduction:typeof value.introduction==='string'?value.introduction:'Khám phá lịch sử Việt Nam qua hiện vật, tư liệu và những câu chuyện quân sự.',contactEmail:typeof value.contactEmail==='string'?value.contactEmail:'',defaultLocale:value.defaultLocale==='en'?'en':'vi',version:typeof value.version==='number'?value.version:1};
  }

  async saveSettings(value:unknown,actor:AuthPrincipal){
    const body=asRequestBody(value);assertAllowedKeys(body,['museumName','tagline','introduction','contactEmail','defaultLocale','expectedVersion']);
    const version=requiredVersion(body);const museumName=requiredString(body,'museumName',1,120);const tagline=optionalString(body,'tagline',200)??'';const introduction=optionalString(body,'introduction',2000)??'';const contactEmail=optionalString(body,'contactEmail',320)??'';const defaultLocale=localeOf(body.defaultLocale);
    if(contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail))throw new BadRequestException('Invalid contact email');
    return this.prisma.$transaction(async(tx)=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('museum-public-profile'))`;
      const row=await tx.systemSetting.findUnique({where:{scope_key:{scope:'museum',key:'public_profile'}}});
      const previous=row?.value&&typeof row.value==='object'&&!Array.isArray(row.value)?row.value:{};
      if((previous.version??1)!==version)throw new ConflictException('Settings changed; reload and retry');
      const profile={museumName,tagline,introduction,contactEmail,defaultLocale,version:version+1};
      await tx.systemSetting.upsert({where:{scope_key:{scope:'museum',key:'public_profile'}},create:{scope:'museum',key:'public_profile',value:profile},update:{value:profile}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:'MUSEUM_SETTINGS_UPDATED',resourceType:'SETTING',resourceId:'00000000-0000-4000-8000-000000000010'}});
      return profile;
    });
  }

  async resources(value: unknown) {
    const body = asRequestBody(value); assertAllowedKeys(body, ['q','kind','status','artifactId','offset']);
    const q = optionalString(body,'q',100) ?? ''; const kind = optionalString(body,'kind',20); const status = optionalString(body,'status',30);
    const artifactId = optionalString(body,'artifactId',36); const offset = Number(body.offset ?? 0);
    if (!Number.isSafeInteger(offset) || offset < 0) throw new BadRequestException('Invalid offset');
    if (artifactId) requiredUuid(artifactId, 'artifactId');
    const rows = await this.prisma.mediaFile.findMany({ where: { artifact: { deletedAt: null }, ...(kind ? { kind } : {}), ...(status ? { status } : {}), ...(artifactId ? { artifactId } : {}), OR: [{ title: { contains: q, mode: 'insensitive' } }, { originalName: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }, include: { artifact: { select: { accessionNumber: true, assignedTo: true, createdBy: true } } }, orderBy: [{ createdAt: 'desc' },{ id: 'asc' }], take: 101, skip: offset });
    return { items: rows.slice(0,100).map(({ objectKey: _key, checksumSha256: _checksum, ...row }) => ({ ...row, byteSize: Number(row.byteSize), url: `/api/media/${row.id}/preview`, assignedTo: row.artifact.assignedTo ?? row.artifact.createdBy })), hasMore: rows.length > 100 };
  }

  async updateResource(input: string, value: unknown, actor: AuthPrincipal) {
    const id = requiredUuid(input,'mediaId'); const body = asRequestBody(value);
    assertAllowedKeys(body,['expectedVersion','title','description','credit','license','sourceUrl']);
    const version = requiredVersion(body); const title = requiredString(body,'title',1,300);
    const description = optionalString(body,'description',2000) ?? ''; const credit = optionalString(body,'credit',1000) ?? '';
    const license = optionalString(body,'license',200) ?? ''; const sourceUrl = optionalString(body,'sourceUrl',2000) ?? '';
    if (sourceUrl) { try { if (!['http:','https:'].includes(new URL(sourceUrl).protocol)) throw new Error(); } catch { throw new BadRequestException('Source must be an HTTP(S) URL'); } }
    return this.prisma.$transaction(async (tx) => {
      const media = await tx.mediaFile.findUnique({ where: { id }, include: { artifact: true } });
      if (!media || media.artifact.deletedAt) throw new NotFoundException('Resource not found');
      if ((media.artifact.assignedTo ?? media.artifact.createdBy) !== actor.id) throw new ForbiddenException('Only the assigned editor can edit resource metadata');
      const changed = await tx.mediaFile.updateMany({ where: { id, version }, data: { title,description,credit,license,sourceUrl,version: { increment: 1 } } });
      if (!changed.count) throw new ConflictException('Resource changed; reload and retry');
      await tx.auditEvent.create({ data: { actorId: actor.id, action: 'RESOURCE_METADATA_UPDATED', resourceType: 'MEDIA', resourceId: id } });
      return { id, status: media.status, version: version + 1 };
    });
  }

  async externalVideo(value:unknown,actor:AuthPrincipal){
    const body=asRequestBody(value);assertAllowedKeys(body,['artifactId','url','title','description']);
    const artifactId=requiredUuid(requiredString(body,'artifactId'),'artifactId');
    const id=youtubeId(requiredString(body,'url',1,2000));const url=`https://www.youtube.com/watch?v=${id}`;
    const title=optionalString(body,'title',300);const description=optionalString(body,'description',2000)??'';
    const artifact=await this.prisma.artifact.findFirst({where:{id:artifactId,deletedAt:null}});
    if(!artifact)throw new NotFoundException('Artifact not found');
    if((artifact.assignedTo??artifact.createdBy)!==actor.id)throw new ForbiddenException('Only the assigned editor can add resources');
    let metadata:{title?:string;author_name?:string};
    try{
      const response=await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`,{signal:AbortSignal.timeout(10000)});
      if(!response.ok)throw new BadRequestException('Video không công khai hoặc không cho phép lấy thông tin nhúng.');
      metadata=await response.json() as {title?:string;author_name?:string};
    }catch(error){if(error instanceof BadRequestException)throw error;throw new ServiceUnavailableException('Chưa kết nối được nguồn YouTube. Vui lòng thử lại.');}
    return this.prisma.$transaction(async(tx)=>{
      await tx.$queryRaw`SELECT id FROM artifacts WHERE id=${artifactId}::uuid FOR UPDATE`;
      const current=await tx.artifact.findFirst({where:{id:artifactId,deletedAt:null}});
      if(!current||(current.assignedTo??current.createdBy)!==actor.id)throw new ForbiddenException('Artifact assignment changed');
      const existing=await tx.mediaFile.findUnique({where:{artifactId_externalUrl:{artifactId,externalUrl:url}}});
      if(existing)return{id:existing.id,status:existing.status};
      const media=await tx.mediaFile.create({data:{artifactId,uploadedBy:actor.id,objectKey:`external/youtube/${randomUUID()}`,originalName:`youtube-${id}`,declaredMime:'video/youtube',detectedMime:'video/youtube',byteSize:0,checksumSha256:'',kind:'VIDEO',status:'READY',title:title||metadata.title?.slice(0,300)||'Video tư liệu',description,credit:metadata.author_name?.slice(0,1000)||'Nguồn YouTube',license:'Video nhúng từ kênh gốc; quyền nội dung thuộc chủ sở hữu',sourceUrl:url,externalUrl:url}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:'EXTERNAL_VIDEO_LINKED',resourceType:'MEDIA',resourceId:media.id,redactedChanges:{artifactId,sourceUrl:url}}});
      return{id:media.id,status:media.status};
    });
  }

  async collections(isPublic = false, language?: unknown) {
    const locale = localeOf(language);
    const rows = await this.prisma.collection.findMany({ where: isPublic ? { status: 'PUBLISHED' } : {}, include: { artifacts: { orderBy: { displayOrder: 'asc' }, select: { artifactId: true } }, media: { orderBy: { displayOrder: 'asc' }, include: { media: true } } }, orderBy: { updatedAt: 'desc' } });
    if (!isPublic) return rows.map(({media,...row}) => ({ ...row, artifactIds: row.artifacts.map((item) => item.artifactId), mediaIds: media.map((item)=>item.mediaId) }));
    return rows.map((row) => ({ id: row.id, code: row.code, title: locale === 'en' ? row.titleEn || row.title : row.title, description: locale === 'en' ? row.descriptionEn || row.description : row.description,media:row.media.filter((item)=>item.media.status==='READY').map(({media})=>({id:media.id,title:media.title,kind:media.kind,url:`/api/public/media/${media.id}`,externalUrl:media.externalUrl,altText:media.title,credit:media.credit,license:media.license,sourceUrl:media.sourceUrl})) }));
  }

  async removeResource(input:string,value:unknown,actor:AuthPrincipal){
    const id=requiredUuid(input,'mediaId');const body=asRequestBody(value);assertAllowedKeys(body,['expectedVersion']);const version=requiredVersion(body);
    return this.prisma.$transaction(async(tx)=>{
      const row=await tx.mediaFile.findUnique({where:{id},include:{artifact:true}});if(!row)throw new NotFoundException('Resource not found');
      if((row.artifact.assignedTo??row.artifact.createdBy)!==actor.id)throw new ForbiddenException('Only the assigned editor can remove this resource');
      if(row.version!==version||row.status==='UPLOADED')throw new ConflictException('Resource changed or is still being processed');
      if(await tx.revisionMedia.count({where:{mediaId:id}})||await tx.collectionMedia.count({where:{mediaId:id}}))throw new ConflictException('Resource is referenced by a revision or collection and must remain in history');
      await tx.uploadSession.deleteMany({where:{mediaId:id}});await tx.mediaJob.deleteMany({where:{mediaId:id}});await tx.mediaFile.delete({where:{id}});
      await tx.auditEvent.create({data:{actorId:actor.id,action:'RESOURCE_REMOVED',resourceType:'MEDIA',resourceId:id}});
      return{id,status:'REMOVED'};
    });
  }

  async saveCollection(input: string | null, value: unknown, actor: AuthPrincipal) {
    const body = asRequestBody(value);
    assertAllowedKeys(body,['code','title','titleEn','description','descriptionEn','artifactIds','mediaIds','expectedVersion']);
    const code = requiredString(body,'code',1,80); const title = requiredString(body,'title',1,300);
    const titleEn = optionalString(body,'titleEn',300) ?? ''; const description = optionalString(body,'description',20000) ?? '';
    const descriptionEn = optionalString(body,'descriptionEn',20000) ?? ''; const artifactIds = optionalUuidArray(body,'artifactIds') ?? [];
    const mediaIds=optionalUuidArray(body,'mediaIds')??[];
    const id = input ? requiredUuid(input,'collectionId') : randomUUID(); const version = input ? requiredVersion(body) : 0;
    return this.prisma.$transaction(async (tx) => {
      if (input) {
        const existing = await tx.collection.findUnique({ where: { id } });
        if (!existing) throw new NotFoundException('Collection not found');
        if (existing.createdBy !== actor.id && !actor.permissions.includes('user:manage')) throw new ForbiddenException('Only the author or manager can edit this collection');
        const updated = await tx.collection.updateMany({ where: { id,version,status: 'DRAFT' }, data: { code,title,titleEn,description,descriptionEn,version: { increment: 1 } } });
        if (!updated.count) throw new ConflictException('Only the current draft can be edited');
      } else await tx.collection.create({ data: { id,code,title,titleEn,description,descriptionEn,createdBy: actor.id } });
      if (await tx.artifact.count({ where: { id: { in: artifactIds }, deletedAt: null } }) !== artifactIds.length) throw new BadRequestException('Collection contains an unavailable artifact');
      await tx.collectionArtifact.deleteMany({ where: { collectionId: id } });
      for (const [displayOrder, artifactId] of artifactIds.entries()) await tx.collectionArtifact.create({ data: { collectionId: id,artifactId,displayOrder } });
      if(await tx.mediaFile.count({where:{id:{in:mediaIds},status:'READY',artifactId:{in:artifactIds}}})!==mediaIds.length)throw new BadRequestException('Collection resources must be ready and linked to selected artifacts');
      await tx.collectionMedia.deleteMany({where:{collectionId:id}});
      for(const [displayOrder,mediaId] of mediaIds.entries())await tx.collectionMedia.create({data:{collectionId:id,mediaId,displayOrder}});
      await tx.auditEvent.create({ data: { actorId: actor.id, action: input ? 'COLLECTION_UPDATED' : 'COLLECTION_CREATED', resourceType: 'COLLECTION',resourceId: id } });
      return { id,version: version + 1,status: 'DRAFT' };
    });
  }

  async collectionAction(input: string, action: string, value: unknown, actor: AuthPrincipal) {
    const id = requiredUuid(input,'collectionId'); const body = asRequestBody(value); assertAllowedKeys(body,['expectedVersion','reason']);
    const version = requiredVersion(body); const reason = optionalString(body,'reason',500) ?? '';
    const rules: Record<string,[string,string,string]> = { submit: ['workflow:submit','DRAFT','PENDING'], withdraw: ['workflow:submit','PENDING','DRAFT'], approve: ['workflow:review','PENDING','APPROVED'], reject: ['workflow:review','PENDING','DRAFT'], publish: ['publication:write','APPROVED','PUBLISHED'], unpublish: ['publication:write','PUBLISHED','DRAFT'] };
    const rule = rules[action]; if (!rule) throw new NotFoundException('Unknown action');
    if (!actor.permissions.includes(rule[0])) throw new ForbiddenException('Insufficient permission');
    return this.prisma.$transaction(async (tx) => {
      const row = await tx.collection.findUnique({ where: { id }, include: { artifacts: true } });
      if (!row) throw new NotFoundException('Collection not found');
      if (['submit','withdraw'].includes(action) && row.createdBy !== actor.id && !actor.permissions.includes('user:manage')) throw new ForbiddenException('Only the author or manager can submit/withdraw');
      if (['approve','reject'].includes(action) && row.createdBy === actor.id) throw new ForbiddenException('Author cannot review their own collection');
      if (['reject','unpublish'].includes(action) && reason.length < 3) throw new BadRequestException('A reason is required');
      if (action === 'submit' && (!row.description || !row.artifacts.length)) throw new BadRequestException('Add a story and at least one artifact before submitting');
      const changed = await tx.collection.updateMany({ where: { id,version,status: rule[1] }, data: { status: rule[2],version: { increment: 1 } } });
      if (!changed.count) throw new ConflictException('Collection changed or transition is invalid');
      await tx.auditEvent.create({ data: { actorId: actor.id,action: `COLLECTION_${action.toUpperCase()}`,resourceType: 'COLLECTION',resourceId: id,redactedChanges: { from: rule[1],to: rule[2],reason } } });
      return { id,status: rule[2],version: version + 1 };
    });
  }

  async importCsv(value: unknown, actor: AuthPrincipal, commit: boolean) {
    const body = asRequestBody(value); assertAllowedKeys(body,['csv']);
    const csv = requiredString(body,'csv',1,1048576);
    let records: Array<{ record: Record<string,string>; info: { lines: number } }>;
    const header=csv.split(/\r?\n/,1)[0];const delimiter=header.includes(';')&&!header.includes(',')?';':',';
    try { records = parse(csv,{ columns: true,bom: true,skip_empty_lines: true,trim: true,info: true,max_record_size: 100000,delimiter }); }
    catch { throw new BadRequestException('CSV is malformed. Use the provided UTF-8 template and quote values containing commas.'); }
    if (!records.length || records.length > 1000) throw new BadRequestException('Import 1–1000 records at a time');
    const allowed = ['accessionNumber','title','description','titleEn','descriptionEn','artifactType','period','yearFrom','yearTo','event','location','material','dimensions','provenance','historicalFigure','unit'];
    const seen = new Set<string>(); const preview = []; const errors: Array<{ line: number; message: string }> = []; let created = 0;
    for (const { record,info } of records) {
      try {
        assertAllowedKeys(record,allowed);
        const accessionNumber = requiredString(record,'accessionNumber',1,100); const title = requiredString(record,'title',1,300);
        const description = optionalString(record,'description',20000) ?? ''; const titleEn = optionalString(record,'titleEn',300) ?? ''; const descriptionEn = optionalString(record,'descriptionEn',20000) ?? '';
        if (seen.has(accessionNumber)) throw new BadRequestException('Duplicate inventory code in this CSV'); seen.add(accessionNumber);
        const values: Record<string,unknown> = {};
        for (const key of allowed.filter((key) => !['accessionNumber','title','description','titleEn','descriptionEn'].includes(key))) if (record[key]) values[key] = key.startsWith('year') ? Number(record[key]) : record[key];
        const metadata = parseMetadata(values);
        if (await this.prisma.artifact.findUnique({ where: { accessionNumber }, select: { id: true } })) throw new BadRequestException('Inventory code already exists');
        if (commit) {
          await this.prisma.$transaction(async (tx) => {
            const artifact = await tx.artifact.create({ data: { accessionNumber,metadata,createdBy: actor.id,assignedTo: actor.id,translations: { create: [{ locale: 'vi',title,descriptionText: description,descriptionRich: { type: 'doc',content: [] } }, ...(titleEn ? [{ locale: 'en',title: titleEn,descriptionText: descriptionEn,descriptionRich: { type: 'doc',content: [] } }] : [])] } } });
            await tx.auditEvent.create({ data: { actorId: actor.id,action: 'ARTIFACT_IMPORTED',resourceType: 'ARTIFACT',resourceId: artifact.id,redactedChanges: { line: info.lines } } });
          }); created++;
        }
        preview.push({ line: info.lines,accessionNumber,title });
      } catch (error) { errors.push({ line: info.lines,message: error instanceof BadRequestException ? error.message : error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002' ? 'Inventory code already exists' : 'Could not import this record' }); }
    }
    return { preview,errors,created,total: records.length,valid: preview.length };
  }

  async reports(daysInput: string | undefined, actor: AuthPrincipal) {
    if (!actor.permissions.some((code) => ['user:manage','publication:write'].includes(code))) throw new ForbiddenException('Insufficient permission');
    const days = Number(daysInput ?? 30); if (![7,30,90].includes(days)) throw new BadRequestException('days must be 7, 30 or 90');
    const since = new Date(Date.now()-days*86400000);
    const [daily,popular,totals,resourceKinds] = await Promise.all([
      this.prisma.$queryRaw`SELECT to_char(occurred_at,'YYYY-MM-DD') AS date,count(*) FILTER(WHERE kind='VIEW')::int AS views,count(*) FILTER(WHERE kind='QR')::int AS qr,count(*) FILTER(WHERE kind='DISPLAY')::int AS display FROM public_visits WHERE occurred_at>=${since} GROUP BY 1 ORDER BY 1`,
      this.prisma.$queryRaw`SELECT a.id,a.accession_number AS "accessionNumber",COALESCE(t.title,a.accession_number) AS title,count(*)::int AS visits FROM public_visits v JOIN artifacts a ON a.id=v.artifact_id LEFT JOIN artifact_translations t ON t.artifact_id=a.id AND t.locale='vi' WHERE v.occurred_at>=${since} GROUP BY a.id,t.title ORDER BY visits DESC LIMIT 10`,
      this.prisma.$queryRaw`SELECT count(*) FILTER(WHERE kind='VIEW')::int AS views,count(*) FILTER(WHERE kind='QR')::int AS qr,count(*) FILTER(WHERE kind='DISPLAY')::int AS display FROM public_visits WHERE occurred_at>=${since}`,
      this.prisma.mediaFile.groupBy({ by: ['kind'], _count: true, where: { status: 'READY' } }),
    ]);
    return { days,daily,popular,totals: (totals as unknown[])[0],resourceKinds };
  }
}
