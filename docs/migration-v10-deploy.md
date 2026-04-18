# v10 Deployment — Zero-Downtime Order

The v10 hardening migration tightens RLS and moves a public read path
onto an RPC. The frontend in `master` at commit `4048cff` still hits
the old permissive policies. If you apply the frontend before the SQL,
or the SQL before the admin row exists, the admin panel breaks.

Follow these steps in order. Each step is independently verifiable —
**do not skip verification**.

---

## Preflight (5 min)

1. Confirm you have SQL Editor access to the production Supabase project.
2. Confirm the Vercel project auto-deploys from `master`.
3. Confirm you have a Supabase session (logged in) as an existing admin.
   In Supabase Dashboard → SQL Editor:
   ```sql
   select auth.uid(), auth.email();
   -- should return your uuid + email, NOT null
   ```

---

## Step 1 — Apply v10 to the database

Timing: **no downtime**. RPCs are added, policies are swapped inside a
single transaction. The old frontend keeps working because admins are
still `authenticated` and read policies still permit SELECT up until
the `COMMIT`.

1. Open `supabase/migrations/v10_hardening.sql`.
2. Copy the **entire file** into Supabase SQL Editor.
3. Run.
4. Verify:
   ```sql
   -- as the admin session:
   select public.is_admin();                           -- true
   select count(*) from admin_users;                   -- >= 1
   select * from pg_policies where tablename='guests'; -- 4 rows, all is_admin()

   -- optional: confirm RPC exists
   select proname from pg_proc
    where proname in ('fetch_guest_by_token','redeem_item','unredeem_item');
   ```

**Failure mode:** if step 4 shows 0 rows in `admin_users`, STOP. You'll
lock yourself out. Fix:
```sql
insert into admin_users (id, email)
select auth.uid(), auth.email();
```

---

## Step 2 — Smoke test the old frontend against the new DB

The existing deployed frontend uses direct `from('guests').select()`
calls for admin reads and `fetch_guest_by_token` RPC is not yet called
by PassPage. Both paths should still work after v10 because:

- Admin reads: `guests_admin_select` policy is satisfied (you're admin).
- Public PassPage: old code hits `from('guests').select().eq('token',…)`,
  which is **now blocked** (no public read policy).

**This is why Step 3 must happen immediately.** Between Step 1 and
Step 3 the public invitation page will 404. Plan a <15 min window.

---

## Step 3 — Deploy the new frontend

```bash
git add supabase/migrations vercel.json src/ docs/ .github/ package.json package-lock.json
git commit -m "sec: v10 hardening (RLS, RPCs, CSP, CSV, a11y, CI)"
git push origin master
```

Vercel auto-deploys. Wait for **Ready** status.

**Verify live:**
- Open any valid `/pass/<token>` URL → page renders (RPC works).
- Open admin panel → guests list loads (admin RLS works).
- Try scanning a QR with the check-in RPC → redeem completes.

---

## Step 4 — Anon-key smoke test (critical)

From a private browser window or `curl` with only the **anon** key:

```bash
curl -s "$SUPABASE_URL/rest/v1/guests?select=*&limit=1" \
  -H "apikey: $ANON_KEY"
# Expected: []
```

If this returns any rows, RLS did not take effect. Rollback immediately
(Step 6), investigate, re-run migration.

---

## Step 5 — Post-deploy hardening (manual, ~30 min)

Walk through `docs/security-runbook.md`:

- [ ] §1 Disable public signup
- [ ] §2 Enable CAPTCHA on login
- [ ] §3 Enforce MFA for admins
- [ ] §4 Enable PITR (requires Pro plan)
- [ ] §5 Rotate anon key

---

## Step 6 — Rollback (only if production breaks)

1. In Supabase SQL Editor, paste `supabase/migrations/v10_hardening_rollback.sql` and run.
2. On Vercel, **promote the previous deployment**:
   ```bash
   vercel rollback
   ```
3. File a bug issue with the exact error and the output of Step 4 so
   we can fix before retrying.
