ALTER TABLE artifacts ADD COLUMN metadata JSONB NOT NULL DEFAULT '{}';
ALTER TABLE artifact_revisions ADD COLUMN metadata JSONB NOT NULL DEFAULT '{}';
ALTER TABLE artifact_revisions ADD CONSTRAINT revision_locale_check CHECK (locale IN ('vi','en'));
ALTER TABLE artifact_translations DROP CONSTRAINT artifact_translations_locale_check;
ALTER TABLE artifact_translations ADD CONSTRAINT artifact_translations_locale_check CHECK(locale IN ('vi','en'));
ALTER TABLE term_translations DROP CONSTRAINT term_translations_locale_check;
ALTER TABLE term_translations ADD CONSTRAINT term_translations_locale_check CHECK(locale IN ('vi','en'));
ALTER TABLE media_files DROP CONSTRAINT media_files_size_check;
ALTER TABLE media_files ADD CONSTRAINT media_files_size_check CHECK(byte_size > 0 AND byte_size <= 104857600);
ALTER TABLE media_files ADD COLUMN kind TEXT NOT NULL DEFAULT 'IMAGE' CHECK(kind IN ('IMAGE','VIDEO','AUDIO','PDF','MODEL'));
ALTER TABLE media_files ADD COLUMN title TEXT NOT NULL DEFAULT '';
ALTER TABLE media_files ADD COLUMN description TEXT NOT NULL DEFAULT '';
ALTER TABLE media_files ADD COLUMN credit TEXT NOT NULL DEFAULT '';
ALTER TABLE media_files ADD COLUMN license TEXT NOT NULL DEFAULT '';
ALTER TABLE media_files ADD COLUMN source_url TEXT NOT NULL DEFAULT '';
ALTER TABLE media_files ADD COLUMN duration_seconds DOUBLE PRECISION;
ALTER TABLE media_files ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
CREATE INDEX media_files_kind_status_idx ON media_files(kind,status);
CREATE TABLE collections (
  id UUID PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  description_en TEXT NOT NULL DEFAULT '',
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK(status IN ('DRAFT','PENDING','APPROVED','PUBLISHED')),
  version INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE collection_artifacts (
  collection_id UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  artifact_id UUID NOT NULL REFERENCES artifacts(id) ON DELETE RESTRICT,
  display_order INTEGER NOT NULL,
  PRIMARY KEY(collection_id,artifact_id),
  UNIQUE(collection_id,display_order)
);
CREATE TABLE public_visits (
  id UUID PRIMARY KEY,
  artifact_id UUID NOT NULL REFERENCES artifacts(id) ON DELETE RESTRICT,
  kind TEXT NOT NULL CHECK(kind IN ('VIEW','QR','DISPLAY')),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE collection_media (
  collection_id UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  media_id UUID NOT NULL REFERENCES media_files(id) ON DELETE RESTRICT,
  display_order INTEGER NOT NULL,
  PRIMARY KEY(collection_id,media_id),
  UNIQUE(collection_id,display_order)
);
CREATE INDEX public_visits_occurred_kind_idx ON public_visits(occurred_at,kind);
CREATE INDEX public_visits_artifact_id_idx ON public_visits(artifact_id);
CREATE OR REPLACE FUNCTION protect_revision_content() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'DRAFT' AND
    (NEW.title,NEW.public_name,NEW.description_text,NEW.artifact_type,NEW.metadata,NEW.created_by,NEW.artifact_id,NEW.locale,NEW.revision_number)
    IS DISTINCT FROM
    (OLD.title,OLD.public_name,OLD.description_text,OLD.artifact_type,OLD.metadata,OLD.created_by,OLD.artifact_id,OLD.locale,OLD.revision_number)
  THEN RAISE EXCEPTION 'Only draft content can be edited'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
