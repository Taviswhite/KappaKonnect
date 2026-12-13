# Environments and Supabase project references

## Source of truth

| Purpose | Supabase project ref | Where it is configured |
|---|---|---|
| Active project ("KappaKonnect Demo", us-east-2) | `tlvtqddkoqljabjvythl` | `.env`, `.env.demo` (`VITE_SUPABASE_URL`) |
| Vercel deployment | **unresolved** — Vercel's env currently points at `bqhnlsowskqqhcgkxakq` | Vercel project → Settings → Environment Variables (`.env.vercel` is only a local `vercel env pull` snapshot) |
| Local Supabase CLI stack | n/a | `supabase/config.toml` `project_id` is only a local container name, not a remote link |

As of 2026-10-25, `bqhnlsowskqqhcgkxakq` does not appear in the Supabase
organization that owns `tlvtqddkoqljabjvythl`. Either the Vercel deployment talks
to a project in another account, or it points at a deleted project. **The
owner must decide which project production should use** before Vercel's
variables are changed. Do not edit `.env.vercel` to "fix" this; it changes
nothing on Vercel.

A second project in the same organization, `pdgcvitdmchstvwmwznl`
("Secure Access"), is INACTIVE and unrelated to this app.

## Before running any remote command

The CLI is not linked in this checkout (`supabase/.temp/project-ref` is absent).
Before `supabase db push`, `supabase functions deploy`, or `supabase migration repair`:

```bash
supabase link --project-ref tlvtqddkoqljabjvythl
```

```bash
supabase projects list
```

```bash
cat supabase/.temp/project-ref
```

Confirm the printed ref is the one in the table above, then:

```bash
supabase migration list
```

Local and remote columns must line up; read `docs/MIGRATION_RECONCILIATION.md`
first, because some repo-only migrations must never be pushed.

## Environment files

- `.env.example` — template with placeholders (committed).
- `.env`, `.env.demo` — currently tracked in git even though `.gitignore` lists
  `.env*`. They contain only the project URL and the publishable key, which are
  public by design. Untracking them (`git rm --cached .env .env.demo`) is
  recommended but changes the repository, so it is left to the owner.
- `.env.local`, `.env.vercel` — local only, ignored, contain a short-lived
  `VERCEL_OIDC_TOKEN`. Never commit.

Never place a service-role key in a `VITE_*` variable or any file that the
frontend build reads. Edge functions receive `SUPABASE_SERVICE_ROLE_KEY` from the
Supabase runtime automatically.

## Edge function secrets

| Secret | Function | Purpose |
|---|---|---|
| `ALLOWED_ORIGINS` | login-with-identifier, delete-account | Comma-separated CORS allowlist, e.g. `https://<your-domain>,capacitor://localhost,https://localhost`. Unset = `*` (works, but less strict). |

```bash
supabase secrets set ALLOWED_ORIGINS="https://<your-domain>,capacitor://localhost,https://localhost" --project-ref tlvtqddkoqljabjvythl
```
