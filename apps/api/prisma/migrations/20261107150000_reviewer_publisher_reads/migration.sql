INSERT INTO role_permissions(role_id,permission_id)
SELECT r.id,p.id FROM roles r CROSS JOIN permissions p
WHERE r.code IN ('REVIEWER','PUBLISHER') AND p.code IN ('artifact:read','catalog:read')
ON CONFLICT DO NOTHING;
