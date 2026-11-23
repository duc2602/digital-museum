CREATE UNIQUE INDEX artifact_revisions_identity_locale_key ON artifact_revisions(id,artifact_id,locale);
ALTER TABLE publications ADD CONSTRAINT publications_revision_artifact_locale_fkey
FOREIGN KEY(revision_id,artifact_id,locale) REFERENCES artifact_revisions(id,artifact_id,locale) ON DELETE RESTRICT;

CREATE FUNCTION protect_revision_content() RETURNS trigger AS $$
BEGIN
  IF OLD.status <> 'DRAFT' AND
    (NEW.title,NEW.public_name,NEW.description_text,NEW.artifact_type,NEW.created_by,NEW.artifact_id,NEW.locale,NEW.revision_number)
    IS DISTINCT FROM
    (OLD.title,OLD.public_name,OLD.description_text,OLD.artifact_type,OLD.created_by,OLD.artifact_id,OLD.locale,OLD.revision_number)
  THEN RAISE EXCEPTION 'Only draft content can be edited'; END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER revision_content_guard BEFORE UPDATE ON artifact_revisions FOR EACH ROW EXECUTE FUNCTION protect_revision_content();
