-- CoachHub / InstituteOS Migration 0007:
-- Least-Privileged Read-Only Schema & Security Diagnostics RPC (Service Role Only)
-- Never exposes student, parent, payment, or user row data; metadata & aggregate counts only.

CREATE OR REPLACE FUNCTION public.get_schema_diagnostics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_schemas jsonb;
  v_tables jsonb;
  v_views jsonb;
  v_functions jsonb;
  v_migrations jsonb := '[]'::jsonb;
  v_counts jsonb := '{}'::jsonb;
  v_seeded boolean := false;
BEGIN
  -- 1. Visible PostgreSQL schemas
  SELECT COALESCE(jsonb_agg(nspname ORDER BY nspname), '[]'::jsonb)
  INTO v_schemas
  FROM pg_namespace
  WHERE nspname NOT LIKE 'pg_%'
    AND nspname <> 'information_schema';

  -- 2. Tables with columns, PKs, FKs, indexes, RLS status, and policy metadata
  SELECT COALESCE(jsonb_agg(tbl_obj ORDER BY tbl_obj->>'schema', tbl_obj->>'name'), '[]'::jsonb)
  INTO v_tables
  FROM (
    SELECT jsonb_build_object(
      'schema', n.nspname,
      'name', c.relname,
      'rlsEnabled', c.relrowsecurity,
      'rlsForced', c.relforcerowsecurity,
      'estimatedRows', GREATEST(c.reltuples::bigint, 0),
      'hasOrgId', EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attname = 'organization_id' AND NOT a.attisdropped
      ),
      'hasOrgIndex', EXISTS (
        SELECT 1
        FROM pg_index ix
        JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = ix.indkey[0]
        WHERE ix.indrelid = c.oid AND a.attname = 'organization_id'
      ),
      'columns', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', a.attname,
            'dataType', format_type(a.atttypid, a.atttypmod),
            'isNullable', NOT a.attnotnull,
            'isPrimaryKey', EXISTS (
              SELECT 1 FROM pg_index pi
              WHERE pi.indrelid = c.oid AND pi.indisprimary AND a.attnum = ANY(pi.indkey)
            )
          )
          ORDER BY a.attnum
        )
        FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      ), '[]'::jsonb),
      'foreignKeys', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'column', src_att.attname,
            'refSchema', ref_ns.nspname,
            'refTable', ref_cls.relname,
            'refColumn', ref_att.attname
          )
        )
        FROM pg_constraint con
        JOIN pg_attribute src_att ON src_att.attrelid = con.conrelid AND src_att.attnum = con.conkey[1]
        JOIN pg_class ref_cls ON ref_cls.oid = con.confrelid
        JOIN pg_namespace ref_ns ON ref_ns.oid = ref_cls.relnamespace
        JOIN pg_attribute ref_att ON ref_att.attrelid = con.confrelid AND ref_att.attnum = con.confkey[1]
        WHERE con.conrelid = c.oid AND con.contype = 'f'
      ), '[]'::jsonb),
      'indexes', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', idx_cls.relname,
            'isUnique', ix.indisunique,
            'isPrimary', ix.indisprimary
          )
          ORDER BY idx_cls.relname
        )
        FROM pg_index ix
        JOIN pg_class idx_cls ON idx_cls.oid = ix.indexrelid
        WHERE ix.indrelid = c.oid
      ), '[]'::jsonb),
      'policies', COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'name', pol.polname,
            'command', CASE pol.polcmd
              WHEN 'r' THEN 'SELECT'
              WHEN 'a' THEN 'INSERT'
              WHEN 'w' THEN 'UPDATE'
              WHEN 'd' THEN 'DELETE'
              ELSE 'ALL'
            END,
            'permissive', pol.polpermissive
          )
          ORDER BY pol.polname
        )
        FROM pg_policy pol
        WHERE pol.polrelid = c.oid
      ), '[]'::jsonb)
    ) AS tbl_obj
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE c.relkind IN ('r', 'p')
      AND n.nspname IN ('public', 'auth', 'storage')
  ) sub;

  -- 3. Views in public schema
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object('schema', n.nspname, 'name', c.relname)
    ORDER BY n.nspname, c.relname
  ), '[]'::jsonb)
  INTO v_views
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind = 'v'
    AND n.nspname IN ('public', 'storage');

  -- 4. Functions in public schema
  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'schema', n.nspname,
      'name', p.proname,
      'resultType', pg_get_function_result(p.oid)
    )
    ORDER BY p.proname
  ), '[]'::jsonb)
  INTO v_functions
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public';

  -- 5. Applied Supabase migrations if schema_migrations exists
  BEGIN
    EXECUTE 'SELECT COALESCE(jsonb_agg(version ORDER BY version), ''[]''::jsonb) FROM supabase_migrations.schema_migrations'
    INTO v_migrations;
  EXCEPTION WHEN OTHERS THEN
    v_migrations := '[]'::jsonb;
  END;

  -- 6. Safe aggregate row counts (no PII or row contents)
  v_counts := jsonb_build_object(
    'organizations', (SELECT count(*) FROM public.organizations),
    'profiles', (SELECT count(*) FROM public.profiles),
    'students', (SELECT count(*) FROM public.students),
    'guardians', (SELECT count(*) FROM public.guardians),
    'teachers', (SELECT count(*) FROM public.organization_memberships WHERE role = 'teacher'),
    'employees', (SELECT count(*) FROM public.organization_memberships WHERE role IN ('owner', 'director', 'admin', 'management', 'counsellor')),
    'batches', (SELECT count(*) FROM public.batches),
    'tests', (SELECT count(*) FROM public.tests),
    'questions', (SELECT count(*) FROM public.questions),
    'attendanceRecords', (SELECT count(*) FROM public.attendance_records),
    'feeInvoices', (SELECT count(*) FROM public.fee_invoices),
    'paymentClaims', (SELECT count(*) FROM public.fee_payments)
  );

  SELECT EXISTS (SELECT 1 FROM public.organizations WHERE slug = 'demo-academy')
  INTO v_seeded;

  RETURN jsonb_build_object(
    'databaseName', current_database(),
    'serverVersion', version(),
    'schemas', v_schemas,
    'tables', v_tables,
    'views', v_views,
    'functions', v_functions,
    'appliedMigrations', v_migrations,
    'aggregateCounts', v_counts,
    'seedDemoAcademyPresent', v_seeded
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_schema_diagnostics() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_schema_diagnostics() TO service_role;
