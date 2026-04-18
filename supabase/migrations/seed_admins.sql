-- ============================================================
-- Seed admin_users from auth.users
-- ============================================================
-- Promotes the four operational admin accounts. Requires that each
-- email already exists in auth.users (create them via Supabase
-- Dashboard → Authentication → Users → Invite/Add user first).
-- Idempotent: re-running is a no-op thanks to ON CONFLICT.
-- ============================================================

INSERT INTO admin_users (id, email)
SELECT id, email
  FROM auth.users
 WHERE email IN (
   'adminalex@gmail.com',
   'adminlou@gmail.com',
   'admincarlos@gmail.com',
   'admin@gmail.com'
 )
ON CONFLICT (id) DO NOTHING;

-- Verify: should return 4 rows (or the subset whose auth.users row exists).
SELECT id, email FROM admin_users
 WHERE email IN (
   'adminalex@gmail.com',
   'adminlou@gmail.com',
   'admincarlos@gmail.com',
   'admin@gmail.com'
 )
 ORDER BY email;
