import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import QRCode from 'qrcode';
import type { AuthPrincipal } from '../auth/auth.types.js';
import { PrismaService } from '../database/prisma.service.js';
import { StorageService } from '../storage/storage.service.js';
import { asRequestBody, assertAllowedKeys, optionalString, requiredString, requiredUuid, requiredVersion } from '../common/request-validation.js';
import { localeOf, parseMetadata } from '../common/museum-metadata.js';
import { RESOURCE_TYPES } from './resource-validation.js';

type Tx = Prisma.TransactionClient;
type Revision = {
  id: string; artifactId: string; revisionNumber: number; title: string; publicName: string;
  description: string; artifactType: string; createdBy: string; status: string; version: number;
  locale: string; metadata: Prisma.InputJsonObject;
};
const revisionColumns = Prisma.sql`r.id,r.artifact_id AS "artifactId",r.revision_number AS "revisionNumber",r.title,
 r.public_name AS "publicName",r.description_text AS description,r.artifact_type AS "artifactType",
 r.created_by AS "createdBy",r.status,r.version,r.locale,r.metadata`;
const rules: Record<string, { permission: string; from: string; to: string }> = {
  submit: { permission: 'workflow:submit', from: 'DRAFT', to: 'PENDING' },
  withdraw: { permission: 'workflow:submit', from: 'PENDING', to: 'DRAFT' },
  approve: { permission: 'workflow:review', from: 'PENDING', to: 'APPROVED' },
  reject: { permission: 'workflow:review', from: 'PENDING', to: 'DRAFT' },
  publish: { permission: 'publication:write', from: 'APPROVED', to: 'PUBLISHED' },
  unpublish: { permission: 'publication:write', from: 'PUBLISHED', to: 'UNPUBLISHED' },
};

@Injectable()
export class ContentService {
  constructor(private readonly prisma: PrismaService, private readonly storage: StorageService) {}

  private async artifact(tx: Tx, id: string, actor: AuthPrincipal, write = false) {
    const rows = await tx.$queryRaw<Array<{ id: string; assigned_to: string | null; created_by: string; version: number; metadata: Prisma.InputJsonObject }>>`
      SELECT id,assigned_to,created_by,version,metadata FROM artifacts WHERE id=${id}::uuid AND deleted_at IS NULL FOR UPDATE`;
    if (!rows[0]) throw new NotFoundException('Artifact not found');
    if (write && (rows[0].assigned_to ?? rows[0].created_by) !== actor.id) {
      throw new ForbiddenException('Only the assigned editor can edit this artifact');
    }
    return rows[0];
  }

  private async audit(tx: Tx, actor: AuthPrincipal, action: string, id: string, changes: Prisma.InputJsonObject = {}) {
    await tx.auditEvent.create({ data: { actorId: actor.id, action, resourceType: 'CONTENT', resourceId: id, redactedChanges: changes } });
  }

  private async lockRevision(tx: Tx, id: string, actor: AuthPrincipal, write: boolean) {
    const references = await tx.$queryRaw<Array<{ artifactId: string }>>`SELECT artifact_id AS "artifactId" FROM artifact_revisions WHERE id=${id}::uuid`;
    if (!references[0]) throw new NotFoundException('Revision not found');
    // Always lock the artifact first, then its revisions. Concurrent publications of
    // different revisions cannot deadlock while superseding the previous revision.
    await this.artifact(tx, references[0].artifactId, actor, write);
    const rows = await tx.$queryRaw<Revision[]>(Prisma.sql`SELECT ${revisionColumns} FROM artifact_revisions r WHERE r.id=${id}::uuid FOR UPDATE`);
    if (!rows[0]) throw new NotFoundException('Revision not found');
    return rows[0];
  }

  async assign(artifactIdInput: string, value: unknown, actor: AuthPrincipal) {
    const id = requiredUuid(artifactIdInput, 'artifactId');
    const body = asRequestBody(value); assertAllowedKeys(body, ['assignedTo', 'expectedVersion']);
    const assignedTo = requiredUuid(requiredString(body, 'assignedTo'), 'assignedTo');
    const version = requiredVersion(body);
    return this.prisma.$transaction(async (tx) => {
      await this.artifact(tx, id, actor);
      const target = await tx.user.findFirst({ where: { id: assignedTo, status: 'ACTIVE', deletedAt: null, roles: { some: { role: { permissions: { some: { permission: { code: 'artifact:write' } } } } } } } });
      if (!target) throw new BadRequestException('Assignee must be an active editor');
      const changed = await tx.$executeRaw`UPDATE artifacts SET assigned_to=${assignedTo}::uuid,version=version+1,updated_at=NOW() WHERE id=${id}::uuid AND version=${version}`;
      if (!changed) throw new ConflictException('Artifact changed; reload and retry');
      await this.audit(tx, actor, 'ARTIFACT_ASSIGNED', id, { assignedTo });
      return { id, assignedTo, version: version + 1 };
    });
  }

  async workspace(artifactIdInput: string, actor: AuthPrincipal) {
    const id = requiredUuid(artifactIdInput, 'artifactId');
    return this.prisma.$transaction(async (tx) => {
      const artifact = await this.artifact(tx, id, actor);
      const media = await tx.$queryRaw`SELECT id,original_name AS "originalName",kind,title,status,detected_mime AS "mimeType",external_url AS "externalUrl",duration_seconds AS "durationSeconds",rejection_reason AS "rejectionReason" FROM media_files WHERE artifact_id=${id}::uuid ORDER BY created_at`;
      const revisions = await tx.$queryRaw<Revision[]>(Prisma.sql`SELECT ${revisionColumns} FROM artifact_revisions r WHERE artifact_id=${id}::uuid ORDER BY revision_number DESC`);
      const expanded = [];
      for (const revision of revisions) {
        const images = await tx.$queryRaw`SELECT media_id AS "mediaId",caption,alt_text AS "altText",display_order AS "displayOrder" FROM revision_media WHERE revision_id=${revision.id}::uuid ORDER BY display_order`;
        const events = await tx.$queryRaw`SELECT w.id,w.from_status AS "fromStatus",w.to_status AS "toStatus",u.display_name AS actor,w.reason,w.occurred_at AS "occurredAt" FROM workflow_events w JOIN users u ON u.id=w.actor_id WHERE revision_id=${revision.id}::uuid ORDER BY occurred_at,id`;
        expanded.push({ ...revision, media: images, events });
      }
      return { assignedTo: artifact.assigned_to ?? artifact.created_by, artifactVersion: artifact.version, metadata: artifact.metadata, media, revisions: expanded };
    });
  }

  async createUpload(artifactIdInput: string, value: unknown, actor: AuthPrincipal) {
    const artifactId = requiredUuid(artifactIdInput, 'artifactId');
    const body = asRequestBody(value);
    assertAllowedKeys(body, ['originalName','mimeType','checksumSha256','byteSize']);
    const originalName = requiredString(body, 'originalName', 1, 255);
    const mime = requiredString(body, 'mimeType', 1, 100);
    const checksum = requiredString(body, 'checksumSha256', 64, 64).toLowerCase();
    const size = body.byteSize;
    const policy = RESOURCE_TYPES[mime];
    if (!policy || !/^[a-f0-9]{64}$/.test(checksum) || typeof size !== 'number' || !Number.isInteger(size) || size < 1 || size > policy.max) {
      throw new BadRequestException('Allowed: JPG/PNG (10 MB), MP4/WebM (100 MB), MP3/WAV/OGG/PDF (25 MB), self-contained GLB (50 MB), with SHA-256 checksum');
    }
    const mediaId = randomUUID(); const id = randomUUID(); const key = `quarantine/${artifactId}/${mediaId}`;
    const uploadUrl = await this.storage.createUploadUrl(key);
    await this.prisma.$transaction(async (tx) => {
      await this.artifact(tx, artifactId, actor, true);
      await tx.$executeRaw`INSERT INTO media_files(id,artifact_id,uploaded_by,object_key,original_name,declared_mime,byte_size,checksum_sha256,kind,title) VALUES(${mediaId}::uuid,${artifactId}::uuid,${actor.id}::uuid,${key},${originalName},${mime},${BigInt(size)},${checksum},${policy.kind},${originalName})`;
      await tx.$executeRaw`INSERT INTO upload_sessions(id,media_id,actor_id,expires_at,status) VALUES(${id}::uuid,${mediaId}::uuid,${actor.id}::uuid,NOW()+interval '15 minutes','OPEN')`;
      await this.audit(tx, actor, 'MEDIA_UPLOAD_STARTED', mediaId);
    });
    return { id, mediaId, uploadUrl, expiresInSeconds: 900 };
  }

  async finalizeUpload(input: string, actor: AuthPrincipal) {
    const id = requiredUuid(input, 'sessionId');
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ media_id: string; artifact_id: string; object_key: string; byte_size: bigint; status: string }>>`
        SELECT s.media_id,m.artifact_id,m.object_key,m.byte_size,s.status FROM upload_sessions s JOIN media_files m ON m.id=s.media_id
        WHERE s.id=${id}::uuid AND s.actor_id=${actor.id}::uuid AND s.expires_at>NOW() FOR UPDATE OF s`;
      const row = rows[0]; if (!row) throw new NotFoundException('Upload session not found or expired');
      await this.artifact(tx, row.artifact_id, actor, true);
      if (row.status === 'FINALIZED') return { id: row.media_id, status: 'UPLOADED' };
      if (row.status !== 'OPEN') throw new ConflictException('Upload is closed');
      const stat = await this.storage.statObject(row.object_key).catch(() => { throw new BadRequestException('Upload the file before finalizing'); });
      if (BigInt(stat.size) !== row.byte_size) throw new BadRequestException('Uploaded size does not match');
      await tx.$executeRaw`UPDATE upload_sessions SET status='FINALIZED' WHERE id=${id}::uuid`;
      await tx.$executeRaw`UPDATE media_files SET status='UPLOADED',finalized_at=NOW() WHERE id=${row.media_id}::uuid`;
      // Durable DB-backed work item: Redis outages cannot lose the validation request.
      await tx.$executeRaw`INSERT INTO media_jobs(media_id) VALUES(${row.media_id}::uuid) ON CONFLICT DO NOTHING`;
      await this.audit(tx, actor, 'MEDIA_UPLOAD_FINALIZED', row.media_id);
      return { id: row.media_id, status: 'UPLOADED' };
    });
  }

  private parseRevision(value: unknown) {
    const body = asRequestBody(value);
    assertAllowedKeys(body, ['title','publicName','description','artifactType','media','expectedVersion','locale','metadata']);
    const title = optionalString(body, 'title', 300) ?? '';
    const publicName = optionalString(body, 'publicName', 300) ?? '';
    const description = optionalString(body, 'description', 20000) ?? '';
    const artifactType = optionalString(body, 'artifactType', 200) ?? '';
    if (!Array.isArray(body.media) || body.media.length > 50) throw new BadRequestException('media must contain up to 50 images');
    const media = body.media.map((value) => {
      const item = asRequestBody(value); assertAllowedKeys(item, ['mediaId','caption','altText']);
      return { mediaId: requiredUuid(requiredString(item, 'mediaId'), 'mediaId'), caption: optionalString(item, 'caption', 1000) ?? '', altText: optionalString(item, 'altText', 1000) ?? '' };
    });
    if (new Set(media.map((item) => item.mediaId)).size !== media.length) throw new BadRequestException('Duplicate image');
    return { title, publicName, description, artifactType, media, locale: localeOf(body.locale), metadata: body.metadata === undefined ? undefined : parseMetadata(body.metadata) };
  }

  private async saveImages(tx: Tx, id: string, artifactId: string, images: ReturnType<ContentService['parseRevision']>['media']) {
    await tx.$executeRaw`DELETE FROM revision_media WHERE revision_id=${id}::uuid`;
    for (const [index, image] of images.entries()) {
      const count = await tx.$executeRaw`INSERT INTO revision_media(revision_id,media_id,caption,alt_text,display_order)
        SELECT ${id}::uuid,id,${image.caption},${image.altText},${index} FROM media_files
        WHERE id=${image.mediaId}::uuid AND artifact_id=${artifactId}::uuid AND status='READY'`;
      if (count !== 1) throw new BadRequestException('Image must be validated and belong to this artifact');
    }
  }

  async createRevision(input: string, value: unknown, actor: AuthPrincipal) {
    const artifactId = requiredUuid(input, 'artifactId'); const draft = this.parseRevision(value); const id = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      const artifact = await this.artifact(tx, artifactId, actor, true);
      const numbers = await tx.$queryRaw<Array<{ next: number }>>`SELECT COALESCE(MAX(revision_number),0)::int+1 next FROM artifact_revisions WHERE artifact_id=${artifactId}::uuid`;
      const metadata = JSON.stringify(draft.metadata ?? artifact.metadata ?? {});
      await tx.$executeRaw`INSERT INTO artifact_revisions(id,artifact_id,revision_number,title,public_name,description_text,artifact_type,created_by,locale,metadata)
        VALUES(${id}::uuid,${artifactId}::uuid,${numbers[0].next},${draft.title},${draft.publicName},${draft.description},${draft.artifactType},${actor.id}::uuid,${draft.locale},${metadata}::jsonb)`;
      await this.saveImages(tx, id, artifactId, draft.media);
      await tx.$executeRaw`INSERT INTO workflow_events(id,revision_id,to_status,actor_id) VALUES(${randomUUID()}::uuid,${id}::uuid,'DRAFT',${actor.id}::uuid)`;
      await this.audit(tx, actor, 'REVISION_CREATED', id);
    });
    return { id, status: 'DRAFT', version: 1 };
  }

  async updateRevision(input: string, value: unknown, actor: AuthPrincipal) {
    const id = requiredUuid(input, 'revisionId'); const draft = this.parseRevision(value); const version = requiredVersion(asRequestBody(value));
    return this.prisma.$transaction(async (tx) => {
      const row = await this.lockRevision(tx, id, actor, true);
      if (row.status !== 'DRAFT' || row.version !== version) throw new ConflictException('Only the current draft can be edited; reload or copy it');
      await tx.$executeRaw`UPDATE artifact_revisions SET title=${draft.title},public_name=${draft.publicName},description_text=${draft.description},artifact_type=${draft.artifactType},metadata=${JSON.stringify(draft.metadata ?? row.metadata ?? {})}::jsonb,locale=${draft.locale},version=version+1 WHERE id=${id}::uuid`;
      await this.saveImages(tx, id, row.artifactId, draft.media);
      await this.audit(tx, actor, 'REVISION_UPDATED', id);
      return { id, status: 'DRAFT', version: version + 1 };
    });
  }

  async transition(input: string, action: string, value: unknown, actor: AuthPrincipal) {
    const rule = rules[action]; if (!rule) throw new NotFoundException('Unknown workflow action');
    if (!actor.permissions.includes(rule.permission)) throw new ForbiddenException('Insufficient permission');
    const id = requiredUuid(input, 'revisionId'); const body = asRequestBody(value);
    assertAllowedKeys(body, ['expectedVersion','reason']); const version = requiredVersion(body);
    const reason = optionalString(body, 'reason', 500) ?? null;
    return this.prisma.$transaction(async (tx) => {
      const row = await this.lockRevision(tx, id, actor, ['submit','withdraw'].includes(action));
      if (row.status !== rule.from || row.version !== version) throw new ConflictException('Revision changed or transition is invalid');
      if (['approve','reject'].includes(action) && row.createdBy === actor.id) throw new ForbiddenException('Author cannot review their own revision');
      if (['reject','unpublish'].includes(action) && (!reason || reason.length < 3)) throw new BadRequestException('A reason of at least 3 characters is required');
      if (action === 'submit') {
        const images = await tx.$queryRaw<Array<{ count: number }>>`SELECT count(*)::int count FROM revision_media rm JOIN media_files m ON m.id=rm.media_id WHERE revision_id=${id}::uuid AND trim(rm.alt_text)<>'' AND m.status='READY' AND m.kind='IMAGE'`;
        if (!row.title || !row.publicName || !row.description || !row.artifactType || !images[0].count) throw new BadRequestException('Title, public name, type, content and an image with alt text are required');
      }
      if (action === 'publish') {
        const old = await tx.$queryRaw<Array<{ revision_id: string }>>`SELECT revision_id FROM publications WHERE artifact_id=${row.artifactId}::uuid AND locale=${row.locale} AND status='PUBLISHED' FOR UPDATE`;
        for (const previous of old) {
          await tx.$executeRaw`UPDATE artifact_revisions SET status='SUPERSEDED',version=version+1 WHERE id=${previous.revision_id}::uuid`;
          await tx.$executeRaw`INSERT INTO workflow_events(id,revision_id,from_status,to_status,actor_id) VALUES(${randomUUID()}::uuid,${previous.revision_id}::uuid,'PUBLISHED','SUPERSEDED',${actor.id}::uuid)`;
        }
        await tx.$executeRaw`UPDATE publications SET status='UNPUBLISHED',unpublished_at=NOW(),unpublish_reason='Superseded' WHERE artifact_id=${row.artifactId}::uuid AND locale=${row.locale} AND status='PUBLISHED'`;
        await tx.$executeRaw`INSERT INTO publications(id,artifact_id,revision_id,published_by,locale) VALUES(${randomUUID()}::uuid,${row.artifactId}::uuid,${id}::uuid,${actor.id}::uuid,${row.locale})`;
      }
      if (action === 'unpublish') await tx.$executeRaw`UPDATE publications SET status='UNPUBLISHED',unpublished_at=NOW(),unpublish_reason=${reason} WHERE revision_id=${id}::uuid AND status='PUBLISHED'`;
      await tx.$executeRaw`UPDATE artifact_revisions SET status=${rule.to},version=version+1 WHERE id=${id}::uuid`;
      await tx.$executeRaw`INSERT INTO workflow_events(id,revision_id,from_status,to_status,actor_id,reason) VALUES(${randomUUID()}::uuid,${id}::uuid,${row.status},${rule.to},${actor.id}::uuid,${reason})`;
      await this.audit(tx, actor, `REVISION_${action.toUpperCase()}`, id, { from: row.status, to: rule.to, reason });
      return { id, status: rule.to, version: version + 1 };
    });
  }

  async publicSearch(query: string, filters: { locale?: string; type?: string; period?: string; yearFrom?: number; yearTo?: number; collectionId?: string } = {}) {
    const search = `%${query.slice(0, 100)}%`;
    const locale = localeOf(filters.locale);
    return this.prisma.$queryRaw`SELECT p.artifact_id AS "artifactId",r.title,r.public_name AS "publicName",r.description_text AS description,r.artifact_type AS "artifactType",r.metadata,r.locale,
      (SELECT '/api/public/media/' || m.id FROM revision_media rm JOIN media_files m ON m.id=rm.media_id WHERE rm.revision_id=r.id AND m.kind='IMAGE' AND m.status='READY' ORDER BY rm.display_order LIMIT 1) AS "coverUrl"
      FROM publications p JOIN artifact_revisions r ON r.id=p.revision_id JOIN artifacts a ON a.id=p.artifact_id
      WHERE p.status='PUBLISHED' AND a.deleted_at IS NULL AND r.locale=${locale}
      AND (r.title ILIKE ${search} OR r.public_name ILIKE ${search} OR r.description_text ILIKE ${search})
      AND (${filters.type ?? ''}='' OR r.artifact_type ILIKE ${filters.type ?? ''})
      AND (${filters.period ?? ''}='' OR r.metadata->>'period' ILIKE ${filters.period ?? ''})
      AND (${filters.yearFrom ?? null}::int IS NULL OR COALESCE((r.metadata->>'yearTo')::int,(r.metadata->>'yearFrom')::int)>=${filters.yearFrom ?? null}::int)
      AND (${filters.yearTo ?? null}::int IS NULL OR (r.metadata->>'yearFrom')::int<=${filters.yearTo ?? null}::int)
      AND (${filters.collectionId ?? null}::uuid IS NULL OR EXISTS(SELECT 1 FROM collection_artifacts ca JOIN collections c ON c.id=ca.collection_id WHERE ca.artifact_id=a.id AND c.id=${filters.collectionId ?? null}::uuid AND c.status='PUBLISHED'))
      ORDER BY p.published_at DESC LIMIT 100`;
  }

  async publicArtifact(input: string, language: string = 'vi', visit: 'VIEW' | 'QR' | 'DISPLAY' | false = 'VIEW') {
    const id = requiredUuid(input, 'artifactId');
    const locale = localeOf(language);
    const rows = await this.prisma.$queryRaw<Array<{ artifactId: string; revisionId: string; title: string; publicName: string; description: string; artifactType: string }>>`
      SELECT p.artifact_id AS "artifactId",r.id AS "revisionId",r.title,r.public_name AS "publicName",r.description_text AS description,r.artifact_type AS "artifactType",r.metadata,r.locale
      FROM publications p JOIN artifact_revisions r ON r.id=p.revision_id JOIN artifacts a ON a.id=p.artifact_id
      WHERE p.artifact_id=${id}::uuid AND p.status='PUBLISHED' AND a.deleted_at IS NULL AND r.locale=${locale} LIMIT 1`;
    if (!rows[0]) throw new NotFoundException('Public artifact not found');
    const { revisionId, ...result } = rows[0];
    const media = await this.prisma.$queryRaw<Array<{ id: string; caption: string; altText: string }>>`SELECT m.id,m.kind,m.detected_mime AS "mimeType",m.title,m.credit,m.license,m.source_url AS "sourceUrl",m.external_url AS "externalUrl",rm.caption,rm.alt_text AS "altText" FROM revision_media rm JOIN media_files m ON m.id=rm.media_id WHERE rm.revision_id=${revisionId}::uuid AND m.status='READY' ORDER BY rm.display_order`;
    if (visit) await this.prisma.publicVisit.create({ data: { artifactId: id, kind: visit } });
    return { ...result, media: media.map((item) => ({ ...item, url: `/api/public/media/${item.id}` })) };
  }

  async readMedia(input: string, actor?: AuthPrincipal) {
    const id = requiredUuid(input, 'mediaId');
    const rows = actor
      ? await this.prisma.$queryRaw<Array<{ object_key: string; detected_mime: string; external_url: string|null }>>`SELECT object_key,detected_mime,external_url FROM media_files WHERE id=${id}::uuid AND status='READY'`
      : await this.prisma.$queryRaw<Array<{ object_key: string; detected_mime: string; external_url: string|null }>>`SELECT m.object_key,m.detected_mime,m.external_url FROM media_files m JOIN artifacts a ON a.id=m.artifact_id WHERE m.id=${id}::uuid AND m.status='READY' AND a.deleted_at IS NULL AND (EXISTS(SELECT 1 FROM revision_media rm JOIN publications p ON p.revision_id=rm.revision_id WHERE rm.media_id=m.id AND p.status='PUBLISHED') OR EXISTS(SELECT 1 FROM collection_media cm JOIN collections c ON c.id=cm.collection_id WHERE cm.media_id=m.id AND c.status='PUBLISHED')) LIMIT 1`;
    if (!rows[0]) throw new NotFoundException('Media not found');
    return { bytes: rows[0].external_url?Buffer.alloc(0):await this.storage.readObject(rows[0].object_key), mime: rows[0].detected_mime, externalUrl: rows[0].external_url };
  }

  async createQr(input: string, actor: AuthPrincipal) {
    const id = requiredUuid(input, 'artifactId');
    return this.prisma.$transaction(async (tx) => {
      await this.artifact(tx, id, actor);
      const rows = await tx.$queryRaw<Array<{ token: string }>>`INSERT INTO qr_codes(id,artifact_id,token,created_by) VALUES(${randomUUID()}::uuid,${id}::uuid,${randomUUID().replaceAll('-', '')},${actor.id}::uuid) ON CONFLICT(artifact_id) DO UPDATE SET artifact_id=EXCLUDED.artifact_id RETURNING token`;
      await this.audit(tx, actor, 'QR_ISSUED', id);
      return { token: rows[0].token, url: this.qrUrl(rows[0].token), svgUrl: `/api/public/qr/${rows[0].token}/image` };
    });
  }

  private qrUrl(token: string) { return `${process.env.PUBLIC_BASE_URL ?? 'http://localhost:8080'}/qr/${token}`; }

  async qrImage(token: string) {
    const rows = await this.prisma.$queryRaw<Array<{ id: string }>>`SELECT id FROM qr_codes WHERE token=${token}`;
    if (!rows.length) throw new NotFoundException('QR not found');
    return QRCode.toString(this.qrUrl(token), { type: 'svg', margin: 2 });
  }

  async resolveQr(token: string, locale = 'vi') {
    const rows = await this.prisma.$queryRaw<Array<{ artifact_id: string }>>`SELECT artifact_id FROM qr_codes WHERE token=${token}`;
    if (!rows[0]) throw new NotFoundException('QR not found');
    try { return await this.publicArtifact(rows[0].artifact_id, locale, 'QR'); }
    catch (error) { if (error instanceof NotFoundException) return { status: 'UNPUBLISHED', message: 'Nội dung này hiện không còn công khai.' }; throw error; }
  }
}
