# Threat Model — BabyPass

STRIDE-based threat analysis of the BabyPass guest-management app after
applying the v10 hardening migration.

## System assets

| Asset | Sensitivity | Why |
| --- | --- | --- |
| Guest PII (name, phone, token) | **High** | Token grants impersonation on `/pass/:token`; phone enables harassment. |
| Admin credentials | **Critical** | Full control of guest list, redemptions, event data. |
| Redemption counters | Medium | Abuse = people skipping the line or double-dipping. |
| Event content (photos, playlist URL) | Low | Already public-by-design. |
| Audit log | High | Primary forensic record. Tampering hides attacks. |

## Actors

| Actor | Motivation | Capability |
| --- | --- | --- |
| Legitimate guest | Attend, confirm RSVP | Anonymous + valid token |
| Curious guest | See other invitees | Anonymous + their own token |
| Malicious ex / stalker | Harvest phone numbers of a specific circle | Anonymous, may know a token |
| Opportunistic attacker | Spam, credential stuffing | Anonymous, automated |
| Compromised admin | Mass exfiltration, tampering | Full admin session |
| Insider (staff) | Skim redemptions | Legitimate admin session |

## STRIDE

### S — Spoofing

| Threat | Mitigation | Residual |
| --- | --- | --- |
| Impersonate another guest on `/pass/:token` | Token is 128-bit UUID; link-sharing risk accepted as low (single-use physical event) | Medium — guest shares link on WhatsApp status, anyone sees |
| Impersonate an admin via signup | SEC-002: admin check is `is_admin()`; signup will be disabled (runbook §1) | Low once runbook §1 applied |
| Fake QR at check-in with attacker origin | SEC-011: `extractTokenFromUrl` rejects foreign origins | Low |
| Fake native prompt spoof | SEC-016: removed `window.prompt()` | Resolved |

### T — Tampering

| Threat | Mitigation | Residual |
| --- | --- | --- |
| Modify another guest's row | SEC-002 RLS requires `is_admin()` for writes | Low |
| RSVP flip via direct `UPDATE` | SEC-008 (v8): direct UPDATE blocked by RLS; only `rsvp_by_token` RPC mutates the row | Low |
| TOCTOU double-redeem | SEC-005: `redeem_item` RPC uses `FOR UPDATE SKIP LOCKED` | Resolved |
| CSV-injection into admin's Excel | SEC-004: `csvCell()` escapes `=+-@\t\r` | Resolved |
| Audit log forgery | `audit_log` has no UPDATE/DELETE policies; only SECURITY DEFINER functions write | Low |

### R — Repudiation

| Threat | Mitigation | Residual |
| --- | --- | --- |
| Admin denies deleting a guest | `audit_log` captures actor + action + timestamp for quota recalcs, redeems, RSVPs | Medium — admin deletes are not yet logged; covered in future migration |
| Guest denies confirming RSVP | `rsvp.confirm` audit row includes token's guest_id | Low |

### I — Information disclosure

| Threat | Mitigation | Residual |
| --- | --- | --- |
| Enumerate all guests via anon REST | SEC-001: public SELECT dropped; `fetch_guest_by_token` returns one row | Resolved |
| Phone in public payload | `fetch_guest_by_token` strips `phone` via `to_jsonb(g) - 'phone'` | Resolved |
| XSS exfiltrates session from admin | SEC-003 / SEC-008: `safeUrl` / `safeImageUrl` validate all admin-controlled URLs; SEC-007 CSP `script-src 'self'` | Low — CSP is the backstop |
| Anon key in client bundle | Accepted by design (Supabase pattern); mitigation is that anon key only reaches RLS-protected surface | Low |
| Referrer leak | SEC-007 CSP `Referrer-Policy: strict-origin-when-cross-origin` | Low |

### D — Denial of service

| Threat | Mitigation | Residual |
| --- | --- | --- |
| RSVP brute force / flood | SEC-006: `rsvp_attempts` table limits 10/min/token | Medium — shared hosting IP limits not yet in place |
| Login brute force | Supabase platform rate limiting + runbook §2 CAPTCHA | Low once §2 applied |
| Token enumeration DoS | Token is 128-bit random; `fetch_guest_by_token` indexed; probability of hit vs load cost negligible | Low |
| Malformed huge CSV crashes admin tab | Papa Parse streams; still bounded by file size in browser memory | Accepted (admin-only, self-DoS) |

### E — Elevation of privilege

| Threat | Mitigation | Residual |
| --- | --- | --- |
| Guest becomes admin via signup | Runbook §1 disables signup + `is_admin()` checks `admin_users` membership, not JWT role | Low once §1 applied |
| RPC bypass of RLS | Every SECURITY DEFINER RPC checks `is_admin()` before mutating | Low — any new RPC must follow same pattern |
| JWT forgery | Supabase uses HS256 with server-held secret; outside our threat boundary | Accepted |
| Admin session hijack via XSS | Combined: CSP (SEC-007) + no `dangerouslySetInnerHTML` in codebase + safeUrl on all user-controlled hrefs | Low |

## Highest-residual risks worth revisiting

1. **Token sharing by guests.** A guest who forwards their pass URL
   on social media leaks their invitation. No technical mitigation
   (would require authenticated guest accounts, which defeats the UX).
   Accept; flag in the invitation's copy that the link is personal.

2. **Admin delete not audited.** Add `audit_log` triggers in v11 for
   `DELETE` on `guests` / `events`.

3. **`rsvp_attempts` not pruned automatically.** Runbook §6 schedules
   it; without the `pg_cron` job the table grows unbounded.
