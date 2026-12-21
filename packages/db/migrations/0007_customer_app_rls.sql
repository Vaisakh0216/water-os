-- Customer app: grants, tenant isolation and sign-in lookup.

ALTER TABLE orders ADD CONSTRAINT orders_recurring_plan_id_fk FOREIGN KEY (recurring_plan_id) REFERENCES recurring_plans(id);

GRANT SELECT, INSERT, UPDATE ON customer_login_codes, recurring_plans, outbound_messages TO water_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['customer_login_codes','recurring_plans','outbound_messages'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL TO water_app USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())',
      t);
  END LOOP;
END $$;

-- Digits with the country code: '+971 50 123 4567', '00971501234567' and '0501234567' all become '971501234567'.
-- Mirrors normalisePhone() in packages/validation.
CREATE OR REPLACE FUNCTION normalise_phone(p text) RETURNS text
  LANGUAGE sql IMMUTABLE
  AS $$
    SELECT CASE
      WHEN d LIKE '00%' THEN substr(d, 3)
      WHEN d LIKE '0%' THEN '971' || substr(d, 2)
      ELSE d
    END
    FROM (SELECT regexp_replace(p, '\D', '', 'g') AS d) x
  $$;

CREATE INDEX customers_tenant_phone_norm_idx ON customers (tenant_id, normalise_phone(phone));

-- Finds the customer signing in to the customer app, before any tenant is selected.
-- Runs as the owner so it can see across tenants; returns only what sign-in needs.
CREATE OR REPLACE FUNCTION auth_find_customer(p_tenant_slug text, p_phone text)
  RETURNS TABLE (customer_id uuid, tenant_id uuid, tenant_name text, tenant_name_ar text, name text, name_ar text, phone text)
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$
    SELECT c.id, t.id, t.name, t.name_ar, c.name, c.name_ar, c.phone
    FROM customers c JOIN tenants t ON t.id = c.tenant_id
    WHERE t.slug = lower(p_tenant_slug) AND normalise_phone(c.phone) = normalise_phone(p_phone) AND c.active
    ORDER BY c.created_at
    LIMIT 1
  $$;
REVOKE ALL ON FUNCTION auth_find_customer(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION auth_find_customer(text, text) TO water_app;

-- Lets the repeat-order scheduler visit every tenant. Returns ids only.
CREATE OR REPLACE FUNCTION all_tenant_ids() RETURNS SETOF uuid
  LANGUAGE sql STABLE SECURITY DEFINER
  SET search_path = public, pg_temp
  AS $$ SELECT id FROM tenants ORDER BY created_at $$;
REVOKE ALL ON FUNCTION all_tenant_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION all_tenant_ids() TO water_app;
