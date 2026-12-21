-- Local development only. In production, create the login role through your
-- secrets tooling and grant it membership in water_app.
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'water_app') THEN
    CREATE ROLE water_app LOGIN PASSWORD 'water_app';
  END IF;
END $$;
