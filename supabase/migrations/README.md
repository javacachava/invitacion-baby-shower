# Supabase Migrations

Ordered SQL migrations for this project. Apply in numeric order via
`supabase db push` or by pasting each file into the Supabase SQL Editor.

| File | Applied | Notes |
| --- | --- | --- |
| `v1_initial.sql` | legacy | First bootstrap; replaced by `../schema.sql` |
| `v2_legacy.sql` ... `v9_legacy.sql` | legacy | Incremental feature migrations |
| `v10_hardening.sql` | **required** | Security hardening (SEC-001, -002, -005, -006, -013). Idempotent — safe to re-run. |
| `v10_hardening_rollback.sql` | rollback-only | Reverts v10 back to v8-era RLS if production breaks. |

## Apply v10

```sql
-- In Supabase Dashboard → SQL Editor:
-- 1. Paste the full contents of v10_hardening.sql
-- 2. Run
-- 3. Verify:
SELECT public.is_admin();                        -- must return true when logged as admin
SELECT * FROM admin_users WHERE id = auth.uid(); -- must return your row

-- 4. From anon context (logged out):
SELECT * FROM guests LIMIT 1;  -- must return 0 rows
```

## Rollback

Only if v10 breaks production AND the previous frontend commit is redeployed:

```sql
-- Paste v10_hardening_rollback.sql and run.
```
