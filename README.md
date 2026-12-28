# CARDINAL Context

A bilingual project-memory application for moving verified project context between people and AI assistants. Built with Next.js, TypeScript, PostgreSQL, Prisma and Better Auth.

## Full source package

This repository contains the complete 99-file application source tree, including Next.js routes, components, services, PostgreSQL schema and migrations, and tests. The runnable checkout was independently cloned without account credentials and compared with the original [source manifest](SOURCE-MANIFEST.json): every application source/configuration file matches its original SHA-256; only this README has been updated for publication.

```sh
git clone https://github.com/sergejbertov5-droid/CARDINAL-Context.git
cd CARDINAL-Context
```

Alternatively, download the exact archived source in [CARDINAL-Context-Smart-Handoff-Hardened-source.zip](CARDINAL-Context-Smart-Handoff-Hardened-source.zip). It is retained as a verified backup, not required for the Git checkout.

Archive SHA-256: `f7538ec040840e8f5f870c65580ccb339dc4c5e8164d2f4430801d1fd712befd`. The verified archive passed Gitleaks 8.24.3 (zero findings), 94/94 unit tests, TypeScript, production build with an explicit secret, and 2/2 real Firefox E2E tests against disposable PostgreSQL.

```sh
# After downloading the exact source archive:
unzip CARDINAL-Context-Smart-Handoff-Hardened-source.zip
cd cardinal-context
```

Follow Local development below and supply your own environment values. This is a source release candidate, not a live deployment.

## Smart Handoff

Open a project → **Export** → **Smart Handoff**. Describe the next task and choose 2k, 4k or 8k context budget. A deterministic compiler selects relevant active decisions, confirmed memory and open tasks, preserves mandatory constraints and unresolved conflicts, and attaches authenticated record/source links. The preview, clipboard copy and Markdown download are the same document. No model or external AI service is called by this feature.

- The “token” figure is a conservative UTF-8 byte upper envelope for common byte-tokenizers, not a model-specific count. This deliberately underfills some model limits.
- Superseded decisions, completed tasks and pending/archived memories are excluded; stale tasks are explicitly labelled. Conflicting alternatives are not treated as settled decisions.
- Unrelated source transcripts, notes and credentials are not compiled. Secret/private-data exclusion is heuristic and not a guarantee: always check the preview and do not send confidential records to unapproved services. References remain accessible only to authenticated project members.
- When mandatory constraints/conflicts do not fit, or appear sensitive, compilation is blocked instead of silently omitting them. Projects with more than 5,000 records in a category must be narrowed first; no schema migration is required.

## Local development

Use Node.js 22+ and a disposable local PostgreSQL database. The source does not include credentials or production data. Set these environment variables in a local ignored `.env` (do not commit it):

- `DATABASE_URL` — PostgreSQL connection string for your own test database.
- `BETTER_AUTH_SECRET` and `ENCRYPTION_SECRET` — independently generated strong random values (for example `openssl rand -base64 32`). Production fails closed without an explicit auth secret of at least 32 characters and rejects the historical insecure default. Local development without the variable generates an ephemeral process-stable random secret, so sessions may reset on restart. Never publish or rotate encryption secrets without a credential migration plan.
- `BETTER_AUTH_URL` and `NEXT_PUBLIC_APP_URL` — canonical local origin, e.g. `http://localhost:3000`. Deployments must use their own canonical HTTPS origin.

```sh
npm ci
npm run prisma:generate
npm run prisma:migrate
npm run dev
```

Open http://localhost:3000. Existing billing is a sandbox.

### Production safety

Set `BETTER_AUTH_SECRET` during both production build and runtime; generate it outside the repository. Set independent `ENCRYPTION_SECRET`, trusted HTTPS application origin and PostgreSQL connection configuration at deployment. Do not copy `.env` files into version control.

Mail is intentionally unavailable until a genuine delivery transport is implemented and tested. Password reset and verification/OTP issuance routes return HTTP 503 with `EMAIL_NOT_CONFIGURED`, even if `SMTP_URL` is set: an environment variable alone does not implement a sender. Neither email addresses, auth links nor OTP values are logged by the callbacks. Existing normal email/password signup, login and sessions continue; password recovery is not available until a transport is connected. Use a disposable test mailbox and database to validate future mail delivery.

## Checks

```sh
npm test
npm run typecheck
npm run lint
npm run build
npx playwright install firefox
# With a disposable local database and app running:
npx playwright test handoff.spec.ts auth-hardening.spec.ts --workers=1
```

Use a synthetic account only; never run destructive/fixture tests on a real deployment. Tests include 20 bilingual relevance cases, budget and confidentiality handling, access controls, and an end-to-end browser specification.

## Provenance and license

Source derived from the verified CARDINAL Context 1.0.0 working tree. This release candidate is separate from the installed/deployed application and contains no Git history, credentials, database records, build caches or node_modules. The original source includes no explicit LICENSE file; no open-source license is asserted by this archive. Review rights before redistribution or relicensing.
