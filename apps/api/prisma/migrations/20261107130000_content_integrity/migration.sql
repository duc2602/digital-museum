ALTER TABLE artifacts ADD COLUMN IF NOT EXISTS assigned_to UUID;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='artifacts_assigned_to_fkey') THEN
    ALTER TABLE artifacts ADD CONSTRAINT artifacts_assigned_to_fkey FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;
CREATE TABLE IF NOT EXISTS "upload_sessions" (
  id UUID PRIMARY KEY,
  media_id UUID NOT NULL UNIQUE REFERENCES media_files(id) ON DELETE RESTRICT,
  actor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expires_at TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('OPEN','FINALIZED','CANCELLED','EXPIRED'))
);
ALTER TABLE artifact_revisions ADD COLUMN status TEXT NOT NULL DEFAULT 'DRAFT';
ALTER TABLE artifact_revisions ADD COLUMN version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE artifact_revisions ADD COLUMN artifact_type TEXT NOT NULL DEFAULT '';
ALTER TABLE artifact_revisions ADD CONSTRAINT revision_status_check CHECK (status IN ('DRAFT','PENDING','APPROVED','PUBLISHED','UNPUBLISHED','SUPERSEDED'));
ALTER TABLE workflow_events DROP CONSTRAINT workflow_events_status_check;
UPDATE workflow_events SET to_status='DRAFT' WHERE to_status='REJECTED';
UPDATE artifact_revisions r SET status=COALESCE((SELECT to_status FROM workflow_events w WHERE w.revision_id=r.id ORDER BY occurred_at DESC LIMIT 1),'DRAFT');
ALTER TABLE workflow_events ADD CONSTRAINT workflow_events_status_check CHECK (to_status IN ('DRAFT','PENDING','APPROVED','PUBLISHED','UNPUBLISHED','SUPERSEDED'));
CREATE TRIGGER workflow_events_append_only BEFORE UPDATE OR DELETE ON workflow_events FOR EACH ROW EXECUTE FUNCTION prevent_audit_event_mutation();
UPDATE artifacts SET assigned_to=created_by WHERE assigned_to IS NULL;
INSERT INTO roles(id,code,name) VALUES (gen_random_uuid(),'REVIEWER','Kiểm duyệt viên'),(gen_random_uuid(),'PUBLISHER','Truyền thông') ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE (r.code='REVIEWER' AND p.code='workflow:review') OR (r.code='PUBLISHER' AND p.code='publication:write') ON CONFLICT DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE (r.code IN ('ADMIN','MANAGER','EDITOR') AND p.code IN ('media:write','workflow:submit'))
OR (r.code IN ('REVIEWER','PUBLISHER') AND p.code IN ('artifact:read','catalog:read'))
ON CONFLICT DO NOTHING;
-- Review and publication are explicit roles, never implicitly attached to ADMIN.
DELETE FROM role_permissions WHERE role_id IN (SELECT id FROM roles WHERE code='ADMIN')
AND permission_id IN (SELECT id FROM permissions WHERE code IN ('workflow:review','publication:write'));
CREATE TABLE media_jobs (
  media_id UUID PRIMARY KEY REFERENCES media_files(id) ON DELETE RESTRICT,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
