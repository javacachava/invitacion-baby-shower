# Security Runbook

Operator-facing checklist for the BabyPass deployment. Everything here
must be done **by hand in the Supabase / Vercel dashboards** — code
alone cannot set these.

---

## 1. Disable public signup (SEC-002 follow-up)

The v10 migration makes writes admin-only, but leaving signup open
still lets anyone create an `auth.users` row and try their luck.

1. Open **Supabase Dashboard → Authentication → Providers → Email**.
2. Toggle **Enable sign up** → **OFF**.
3. Save.

Admin provisioning is now invite-only: insert into `admin_users` only
for emails you have invited via **Authentication → Users → Invite**.

---

## 2. Enable CAPTCHA on login (SEC-006 follow-up)

1. **Supabase Dashboard → Authentication → Settings → Enable CAPTCHA**.
2. Choose **hCaptcha** or **Cloudflare Turnstile**. Paste the site key
   and secret from the provider.
3. Front-end integration already exists via `supabase.auth.signInWithPassword({options:{captchaToken}})`; if you haven't wired the captcha
   widget yet, enable it server-side first (Supabase rejects logins
   without a token), then ship the widget.

---

## 3. Enforce MFA for admins

1. **Supabase Dashboard → Authentication → MFA** → **Enable TOTP**.
2. For each admin row in `admin_users`, ask the human to enroll:
   ```sql
   -- run as the admin, via their session:
   select * from auth.mfa_list_factors();
   -- then enroll in the app via supabase.auth.mfa.enroll({factorType:'totp'})
   ```
3. Optional hardening: add a policy check that refuses admin writes
   when the session has no `aal: aal2` claim. Deferred to v11.

---

## 4. Enable Point-in-Time Recovery (PITR)

Only available on Supabase **Pro** plan and above.

1. **Supabase Dashboard → Database → Backups**.
2. Enable **Point in Time Recovery**. Retention: 7 days is enough for
   a single-event use case.
3. Record the lowest recoverable timestamp somewhere (e.g. a pinned
   Slack message).

---

## 5. Rotate the anon key

Do this **after** v10 is applied — before the rotation, the old key
could still hit the permissive v6 policies from a cached SDK.

1. **Supabase Dashboard → Project Settings → API → Project API keys**.
2. Click **Regenerate** on `anon` key. A new JWT is issued; the old
   one is invalidated immediately (this will break any active client
   that hasn't refreshed — acceptable for this app).
3. Update Vercel envs:
   ```bash
   vercel env rm VITE_SUPABASE_ANON_KEY production
   vercel env add VITE_SUPABASE_ANON_KEY production
   # paste the new key when prompted
   ```
4. Trigger a redeploy: `vercel --prod` or push an empty commit.
5. Repeat the v10 anon-read smoke test (`SELECT * FROM guests` must
   return 0 rows).

---

## 6. Prune `rsvp_attempts`

v10 creates `rsvp_attempts` to back the per-token throttle. Rows stay
forever unless pruned. Two options:

**Manual (run monthly):**
```sql
select public.prune_rsvp_attempts();
```

**Automated via `pg_cron`:**
```sql
-- Enable once:
create extension if not exists pg_cron;
-- Schedule daily at 03:00:
select cron.schedule('prune-rsvp-attempts', '0 3 * * *',
  $$ select public.prune_rsvp_attempts(); $$);
```

---

## 7. Incident response

If an admin account is suspected compromised:

1. **Supabase Dashboard → Authentication → Users** → click the user →
   **Sign out all sessions**.
2. **Delete the row from `admin_users`** (not `auth.users` — keep the
   audit trail):
   ```sql
   delete from admin_users where email = '<compromised email>';
   ```
3. Review `audit_log`:
   ```sql
   select * from audit_log
    where actor = '<uuid>'
    order by ts desc
    limit 100;
   ```
4. If writes happened, consider PITR restore (§4).

---

## 8. Periodic review (monthly)

- [ ] `select count(*) from admin_users` — does the count match the
      people who should still have admin?
- [ ] `select distinct action, count(*) from audit_log where ts > now() - interval '30 days' group by 1` — any anomalies?
- [ ] `npm audit --omit=dev --audit-level=high` — fail fast on new CVEs.
- [ ] Re-run the anon-read smoke test to catch RLS regressions.
