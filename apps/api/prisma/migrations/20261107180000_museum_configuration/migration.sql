INSERT INTO permissions(id,code,description) VALUES(gen_random_uuid(),'system:configure','Configure the public museum profile') ON CONFLICT(code) DO NOTHING;
INSERT INTO role_permissions(role_id,permission_id) SELECT r.id,p.id FROM roles r CROSS JOIN permissions p WHERE r.code='ADMIN' AND p.code='system:configure' ON CONFLICT DO NOTHING;
