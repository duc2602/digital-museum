CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE "artifacts" ADD COLUMN "assigned_to" UUID;
ALTER TABLE "artifacts" ADD CONSTRAINT "artifacts_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "users"("id") ON DELETE SET NULL;

CREATE TABLE "media_files" (
  "id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "uploaded_by" UUID NOT NULL,
  "object_key" TEXT NOT NULL,
  "original_name" TEXT NOT NULL,
  "declared_mime" TEXT NOT NULL,
  "detected_mime" TEXT,
  "byte_size" BIGINT NOT NULL,
  "checksum_sha256" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING_UPLOAD',
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "finalized_at" TIMESTAMP(3),
  CONSTRAINT "media_files_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "media_files_size_check" CHECK ("byte_size" > 0 AND "byte_size" <= 10485760),
  CONSTRAINT "media_files_status_check" CHECK ("status" IN ('PENDING_UPLOAD', 'UPLOADED', 'READY', 'REJECTED', 'CANCELLED'))
);
CREATE UNIQUE INDEX "media_files_object_key_key" ON "media_files"("object_key");
CREATE INDEX "media_files_artifact_id_status_idx" ON "media_files"("artifact_id", "status");

CREATE TABLE "artifact_revisions" (
  "id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'vi',
  "revision_number" INTEGER NOT NULL,
  "title" TEXT NOT NULL,
  "public_name" TEXT NOT NULL,
  "description_text" TEXT NOT NULL,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "artifact_revisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "artifact_revisions_artifact_id_locale_revision_number_key" ON "artifact_revisions"("artifact_id", "locale", "revision_number");

CREATE TABLE "revision_media" (
  "revision_id" UUID NOT NULL,
  "media_id" UUID NOT NULL,
  "caption" TEXT NOT NULL DEFAULT '',
  "alt_text" TEXT NOT NULL,
  "display_order" INTEGER NOT NULL,
  CONSTRAINT "revision_media_pkey" PRIMARY KEY ("revision_id", "media_id"),
  CONSTRAINT "revision_media_order_check" CHECK ("display_order" >= 0)
);
CREATE UNIQUE INDEX "revision_media_revision_id_display_order_key" ON "revision_media"("revision_id", "display_order");

CREATE TABLE "workflow_events" (
  "id" UUID NOT NULL,
  "revision_id" UUID NOT NULL,
  "from_status" TEXT,
  "to_status" TEXT NOT NULL,
  "actor_id" UUID NOT NULL,
  "reason" TEXT,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "workflow_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workflow_events_status_check" CHECK ("to_status" IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PUBLISHED', 'UNPUBLISHED'))
);
CREATE INDEX "workflow_events_revision_id_occurred_at_idx" ON "workflow_events"("revision_id", "occurred_at" DESC);

CREATE TABLE "publications" (
  "id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "revision_id" UUID NOT NULL,
  "locale" TEXT NOT NULL DEFAULT 'vi',
  "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  "published_by" UUID NOT NULL,
  "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "unpublished_at" TIMESTAMP(3),
  "unpublish_reason" TEXT,
  CONSTRAINT "publications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "publications_status_check" CHECK ("status" IN ('PUBLISHED', 'UNPUBLISHED'))
);
CREATE UNIQUE INDEX "publications_one_published_artifact_locale_key" ON "publications"("artifact_id", "locale") WHERE "status" = 'PUBLISHED';

CREATE TABLE "qr_codes" (
  "id" UUID NOT NULL,
  "artifact_id" UUID NOT NULL,
  "token" TEXT NOT NULL,
  "created_by" UUID NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "qr_codes_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "qr_codes_artifact_id_key" ON "qr_codes"("artifact_id");
CREATE UNIQUE INDEX "qr_codes_token_key" ON "qr_codes"("token");

ALTER TABLE "media_files" ADD CONSTRAINT "media_files_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "artifacts"("id") ON DELETE CASCADE;
ALTER TABLE "media_files" ADD CONSTRAINT "media_files_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT;
ALTER TABLE "artifact_revisions" ADD CONSTRAINT "artifact_revisions_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "artifacts"("id") ON DELETE CASCADE;
ALTER TABLE "artifact_revisions" ADD CONSTRAINT "artifact_revisions_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT;
ALTER TABLE "revision_media" ADD CONSTRAINT "revision_media_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "artifact_revisions"("id") ON DELETE CASCADE;
ALTER TABLE "revision_media" ADD CONSTRAINT "revision_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media_files"("id") ON DELETE RESTRICT;
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "artifact_revisions"("id") ON DELETE RESTRICT;
ALTER TABLE "workflow_events" ADD CONSTRAINT "workflow_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT;
ALTER TABLE "publications" ADD CONSTRAINT "publications_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "artifacts"("id") ON DELETE CASCADE;
ALTER TABLE "publications" ADD CONSTRAINT "publications_revision_id_fkey" FOREIGN KEY ("revision_id") REFERENCES "artifact_revisions"("id") ON DELETE RESTRICT;
ALTER TABLE "publications" ADD CONSTRAINT "publications_published_by_fkey" FOREIGN KEY ("published_by") REFERENCES "users"("id") ON DELETE RESTRICT;
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_artifact_id_fkey" FOREIGN KEY ("artifact_id") REFERENCES "artifacts"("id") ON DELETE CASCADE;
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT;

INSERT INTO "permissions" ("id", "code", "description") VALUES
  (gen_random_uuid(), 'media:write', 'Upload artifact images'),
  (gen_random_uuid(), 'workflow:submit', 'Submit and withdraw artifact revisions'),
  (gen_random_uuid(), 'workflow:review', 'Approve or reject artifact revisions'),
  (gen_random_uuid(), 'publication:write', 'Publish or unpublish approved revisions')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "roles" ("id", "code", "name") VALUES
  (gen_random_uuid(), 'REVIEWER', 'Kiểm duyệt viên'),
  (gen_random_uuid(), 'PUBLISHER', 'Truyền thông')
ON CONFLICT ("code") DO UPDATE SET "name" = EXCLUDED."name";

INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON p.code = 'workflow:review' WHERE r.code = 'REVIEWER'
ON CONFLICT DO NOTHING;
INSERT INTO "role_permissions" ("role_id", "permission_id")
SELECT r.id, p.id FROM "roles" r JOIN "permissions" p ON p.code = 'publication:write' WHERE r.code = 'PUBLISHER'
ON CONFLICT DO NOTHING;
