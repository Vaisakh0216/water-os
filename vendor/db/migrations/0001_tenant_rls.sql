-- Tenant isolation.
--
-- The API connects as water_app, which is not the owner of these tables, so the
-- row-level security policies below always apply to it. Each API request runs in
-- a transaction that sets app.tenant_id; with no setting, every policy matches
-- nothing. Migrations and seeds run as the table owner and are not restricted.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'water_app') THEN
    CREATE ROLE water_app NOLOGIN;
  END IF;
END $$;

CREATE OR REPLACE FUNCTION current_tenant_id() RETURNS uuid
  LANGUAGE sql STABLE
  AS $$ SELECT nullif(current_setting('app.tenant_id', true), '')::uuid $$;

GRANT USAGE ON SCHEMA public TO water_app;
GRANT SELECT, UPDATE (order_seq) ON tenants TO water_app;
GRANT SELECT, INSERT, UPDATE ON users, depots, customers, products, orders TO water_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON order_items TO water_app;
-- The bottle ledger and the audit log are append-only for the application.
GRANT SELECT, INSERT ON bottle_movements, audit_log TO water_app;

ALTER TABLE tenants ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_self ON tenants FOR ALL TO water_app
  USING (id = current_tenant_id()) WITH CHECK (id = current_tenant_id());

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['users','depots','customers','products','orders','order_items','bottle_movements','audit_log'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL TO water_app USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())',
      t);
  END LOOP;
END $$;

-- Login happens before a tenant is known, so the API looks users up through this
-- function. It runs with the owner's rights and returns at most one active user.
CREATE OR REPLACE FUNCTION auth_find_user(p_tenant_slug text, p_email text)
  RETURNS TABLE (user_id uuid, tenant_id uuid, tenant_name text, name text, role user_role, password_hash text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT u.id, t.id, t.name, u.name, u.role, u.password_hash
    FROM users u JOIN tenants t ON t.id = u.tenant_id
    WHERE t.slug = lower(p_tenant_slug) AND u.email = lower(p_email) AND u.active
    LIMIT 1
  $$;
REVOKE ALL ON FUNCTION auth_find_user(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_user(text, text) TO water_app;
