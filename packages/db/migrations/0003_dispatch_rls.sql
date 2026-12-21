-- Tenant isolation and grants for dispatch tables. Same pattern as 0001_tenant_rls.sql.

GRANT SELECT, INSERT, UPDATE ON vehicles, delivery_routes TO water_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON route_stops TO water_app;
-- Proof of delivery is append-only for the application.
GRANT SELECT, INSERT ON delivery_proofs TO water_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['vehicles','delivery_routes','route_stops','delivery_proofs'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL TO water_app USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())',
      t);
  END LOOP;
END $$;
