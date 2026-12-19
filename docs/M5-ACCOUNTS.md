# M5 — Magic-link accounts + artifact sync

Status: client complete, **not yet connected to a real Supabase project**
(no credentials exist). Until Jo does the manual step below, Settings →
Account & sync honestly shows "Not configured", and the only sign-in
available is the explicit local demo (no server, nothing leaves the
device).

## What syncs, what never does

- **Syncs:** artifacts only — chat projects (conversations, scenes,
  snapshots, decision log, slider values), last-write-wins by
  `updatedAt`, deletions propagate as tombstones.
- **Never syncs:** BYOK API keys (LLM + decision provider), provider
  settings, the Supabase anon key/session tokens (device-local), or
  anything from the key store. The sync payload is rebuilt from an
  allowlist and deep-scanned for key-like field names before it leaves
  the device; tests assert a polluted record cannot leak a key
  (`apps/web/src/account/sync.test.ts`).
- Sign-in is passwordless: magic email link, or the 6-digit code from
  the same email (OTP). Sessions refresh automatically before sync.

## Manual step for Jo (one-time, ~5 minutes)

1. Create a free project at https://supabase.com/dashboard (any region).
2. In the project: **SQL Editor → New query**, paste the SQL below, Run.
3. **Authentication → URL Configuration**: set Site URL to
   `https://jon44ai-svg.github.io/Manimize/` and add redirect URLs
   `https://jon44ai-svg.github.io/Manimize/**` and
   `http://127.0.0.1:5173/**` (local dev).
4. **Authentication → Providers → Email**: enabled by default; magic
   link + OTP work out of the box. (Optional: raise the email rate
   limit / configure custom SMTP later — the built-in sender is
   rate-limited.)
5. **Project Settings → API**: copy the **Project URL** and the
   **anon (public) key**.
6. In Manimize: **Settings → Account & sync**, paste URL + anon key,
   "Save config on this device", enter your email, "Email me a magic
   link", open the link (or type the code), then "Sync artifacts now".
   Repeat on a second device with the same URL/key/email to verify
   artifacts arrive; API keys must be re-entered per device by design.

The anon key is public by design — row-level security (below) is what
protects the data. Never paste the `service_role` key into the app.

## SQL to paste (schema + RLS)

```sql
create table if not exists public.artifacts (
  user_id     uuid not null references auth.users (id) on delete cascade,
  artifact_id text not null,
  kind        text not null check (kind = 'project'),
  updated_at  timestamptz not null,
  deleted_at  timestamptz,
  payload     jsonb,
  primary key (user_id, artifact_id),
  check ((deleted_at is null) = (payload is not null))
);

alter table public.artifacts enable row level security;

create policy "own artifacts: select" on public.artifacts
  for select using (auth.uid() = user_id);
create policy "own artifacts: insert" on public.artifacts
  for insert with check (auth.uid() = user_id);
create policy "own artifacts: update" on public.artifacts
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own artifacts: delete" on public.artifacts
  for delete using (auth.uid() = user_id);
```

## Architecture (seams)

`apps/web/src/account/` — `AccountBackend` port with two adapters:
`supabaseClient.ts` (GoTrue Auth REST + PostgREST over injected
`platformFetch`, no SDK dependency) and `mockBackend.ts` (local demo +
tests). `sync.ts` is the LWW/tombstone engine over the existing
`ProjectStore`; `artifacts.ts` owns the allowlist payload +
forbidden-field scan; `stores.ts` persists config/session/tombstones
device-locally; `useAccount.ts` + `AccountPanel.tsx` are the Settings
UI state machine (not-configured / signed-out / link-sent / signed-in /
demo).

Known limits: sync is manual ("Sync artifacts now"), not realtime;
conflicts are whole-project LWW (no per-message merge); in mock chat
mode (`?mock=1`) sync still reads the real IndexedDB project store.
