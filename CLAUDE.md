# CARDINAL CONTEXT — project guide (CLAUDE.md)

## What this is

Next.js 15 (App Router, `output: "standalone"`) app that turns scattered notes,
decisions and tasks into a structured "context engine" per project: deterministic
+ semantic extraction, memory entries, markdown export, BYOK AI credentials,
sandbox billing. Postgres via Prisma, auth via Better Auth, secrets encrypted
with AES-256-GCM.

## Layout (the important bits)

- `app/(app)/…` — guarded UI (dashboard, projects, pricing, account, admin).
  Auth guard is client-side in `app/(app)/layout.tsx` (`authClient.useSession()`).
- `app/api/…` — 26 API routes; all go through `lib/api.ts` → `run(handler, { rateLimitKey })`.
- `lib/services/context-engine-service.ts` — extraction core.
  Deterministic patterns: labeled fact lines (`цель|goal`, `стек|stack`,
  `архитектура|architecture`, `требование|requirement`, `ограничение|constraint`,
  `примечание|note`) and `TODO|TASK|ЗАДАЧА|СДЕЛАТЬ|DONE|ГОТОВО:` markers.
  Markdown checkboxes (`- [ ] …`) become **Project.tasks at import time**,
  never memory entries (documented MVP behavior).
- `lib/services/project-service.ts` — project CRUD; list/create both return
  `_count: { decisions, tasks, sources }` (dashboard renders it directly).
- `lib/services/ai-credentials.ts` + `app/api/workspace/[id]/credentials` —
  BYOK storage: AES-256-GCM at rest, views expose only `keyFingerprint`,
  plaintext decrypts in-process only, never logged.
- `lib/rate-limit.ts` — in-memory sliding window, default 120/min
  (`RATE_LIMIT_PER_MINUTE`), upload 30/min → 429 `RATE_LIMITED`.
  Separately, Better Auth 1.7.x has a built-in limiter: `/sign-up`+`/sign-in`
  3 req/10 s per client IP → E2E helpers serialize signups through
  `tests/e2e/.e2e-signup.lock` + 429 backoff with fresh e-mails.
- `components/use-t.ts` — i18n, cookie `cc-locale` (default "ru"), cross-instance
  sync via `window` event `cc-locale-change`.
- `app/globals.css` — design tokens (`--bg`, `--surface…`, `--accent`,
  `--danger`, `--ok`, `--warn`, silver/typography set); `components/ui.tsx` —
  Card, Button, Input, Label, Badge, Spinner, Empty.

## Build / tests

Follow README.md for local setup, use a disposable PostgreSQL database and synthetic accounts. Run unit tests, typecheck, lint and the build before testing the local browser. Do not deploy or publish without explicit approval.

## Hard rules for this project

- Never print secrets (DB passwords, `BETTER_AUTH_SECRET`, `ENCRYPTION_SECRET`,
  API keys) into chat, logs or reports. Mask values before echoing env files.
- Never perform real payments — billing is sandbox-only (`simulate` flag);
  there is deliberately no webhook route and no cancel/switch action (blocker).
- Do not change the working architecture without a verified need
  ("не изменяй рабочую архитектуру без необходимости").
- E2E test data uses `@example.com` e-mails — that is the only safe handle for
  cleanup (delete workspaces then users where `email LIKE '%@example.com'`;
  the schema cascades all domain data off Workspace, AuditLog FKs are SetNull).
- No infinite self-check loops: one bounded verification run, then report.
