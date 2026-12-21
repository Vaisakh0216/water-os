-- Tenant isolation and grants for van stock and delivery photos. Same pattern as 0001_tenant_rls.sql.
-- All three tables are append-only for the application: corrections are new rows.

GRANT SELECT, INSERT ON van_stock_movements, van_reconciliations, delivery_photos TO water_app;

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['van_stock_movements','van_reconciliations','delivery_photos'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I FOR ALL TO water_app USING (tenant_id = current_tenant_id()) WITH CHECK (tenant_id = current_tenant_id())',
      t);
  END LOOP;
END $$;
