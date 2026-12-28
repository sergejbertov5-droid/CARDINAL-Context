import { expect } from '@playwright/test';
import type { APIRequestContext, Page } from '@playwright/test';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

// Unique test e-mail prefix so Task 8 cleanup can target exactly these rows
// (smoke* from scripts/smoke.sh, e2e* from this suite) without touching real accounts.
export const TEST_EMAIL_PREFIX = 'e2e';

export function uniqueEmail(tag = '') {
  const stamp = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return `e2e${tag ? `-${tag}` : ''}.${stamp}@example.com`;
}

const PASS = 'Test1234!';

// better-auth runs with a non-empty trustedOrigins on the live deploy, so the
// sign-in handler rejects requests without an Origin header (403
// MISSING_OR_NULL_ORIGIN). Raw Playwright APIRequestContexts (Node fetch) do
// not emit Origin automatically, so we add a matching one. Browsers do this
// natively, which is why the UI-driven tests were unaffected.
const ORIGIN = process.env.E2E_BASE_URL ?? 'http://localhost:3000';
const AUTH_HEADERS: Record<string, string> = {
  origin: ORIGIN,
  referer: `${ORIGIN}/`,
};

// better-auth (1.7.x) runs a built-in rate limiter (onRequestRateLimit,
// node_modules/better-auth/dist/api/rate-limiter/index.mjs) whose default
// special rule caps /sign-up and /sign-in at 3 requests per 10s per client
// IP. This suite creates many fresh accounts from one runner IP, so
// unthrottled back-to-back sign-ups get 429 "Too many requests. Please try
// again later." We serialize all sign-ups through a cross-process file lock
// (also covers Playwright's parallel workers) and, if a 429 still arrives
// (another worker consumed the window just before our request), retry with
// backoff and a fresh e-mail. The app-side limiter is left untouched.
const SIGNUP_LOCK = join(process.cwd(), 'tests', 'e2e', '.e2e-signup.lock');

async function withSignupLock<T>(fn: () => Promise<T>): Promise<T> {
  const t0 = Date.now();
  for (;;) {
    try {
      // Exclusive create ("wx") is a cheap cross-process mutex.
      await fs.writeFile(SIGNUP_LOCK, '', { flag: 'wx' });
      break;
    } catch {
      if (Date.now() - t0 > 120_000) {
        throw new Error('Timed out waiting for the e2e sign-up lock');
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  try {
    return await fn();
  } finally {
    await fs.rm(SIGNUP_LOCK, { force: true });
    // Keep the global sign-up pace well under the 3-per-10s window.
    await new Promise((r) => setTimeout(r, 400));
  }
}

/**
 * Register + login a fresh account entirely through the API so we can then
 * drive the workspace/project endpoints. Playwright's APIRequestContext keeps
 * the __Secure-better-auth.session_token cookie set by the login response.
 *
 * Returns the e-mail plus the auto-provisioned personal workspace id (GET
 * /api/workspace auto-creates it on first call).
 */
export async function createAccount(
  request: APIRequestContext,
  tag = '',
): Promise<{ email: string; password: string; workspaceId: string }> {
  // Serialize sign-up + sign-in across workers and tolerate the built-in
  // 429 (retry with a fresh e-mail and a short backoff). Both endpoints share
  // the better-auth 3-per-10s rule, so a 429 can land on either call.
  const result = await withSignupLock(async () => {
    let email = uniqueEmail(tag);
    let reg = await request.post('/api/auth/sign-up/email', {
      data: { name: 'E2E Tester', email, password: PASS },
      headers: AUTH_HEADERS,
    });
    for (let attempt = 0; reg.status() === 429 && attempt < 4; attempt += 1) {
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
      email = uniqueEmail(tag);
      reg = await request.post('/api/auth/sign-up/email', {
        data: { name: 'E2E Tester', email, password: PASS },
        headers: AUTH_HEADERS,
      });
    }
    expect(reg.ok(), `sign-up should succeed but got ${reg.status()}`).toBeTruthy();

    let login = await request.post('/api/auth/sign-in/email', {
      data: { email, password: PASS },
      headers: AUTH_HEADERS,
    });
    for (let attempt = 0; login.status() === 429 && attempt < 4; attempt += 1) {
      await new Promise((r) => setTimeout(r, 4000 * (attempt + 1)));
      login = await request.post('/api/auth/sign-in/email', {
        data: { email, password: PASS },
        headers: AUTH_HEADERS,
      });
    }
    await expect(login, `sign-in should succeed but got ${login.status()}`).toBeOK();

    // GET /api/workspace auto-provisions the personal workspace.
    const ws = await request.get('/api/workspace');
    await expect(ws).toBeOK();
    const wsBody = await ws.json();
    const workspaceId = wsBody?.id ?? wsBody?.workspace?.id;
    expect(workspaceId).toBeTruthy();
    return { email, workspaceId: String(workspaceId) };
  });

  return { ...result, password: PASS };
}

/** Create a project inside a workspace and return its id. */
export async function createProject(
  request: APIRequestContext,
  workspaceId: string,
  name: string,
  goal = 'E2E project',
) {
  const res = await request.post(`/api/workspace/${workspaceId}/projects`, {
    data: { name, goal },
  });
  await expect(res).toBeOK();
  const body = await res.json();
  const projectId = body?.project?.id ?? body?.id;
  expect(projectId).toBeTruthy();
  return String(projectId);
}

/** Import a plain-text source into a project. */
export async function importSource(
  request: APIRequestContext,
  workspaceId: string,
  projectId: string,
  text: string,
) {
  const res = await request.post(
    `/api/workspace/${workspaceId}/projects/${projectId}/import`,
    { data: { title: 'E2E notes', platform: 'web', text } },
  );
  await expect(res).toBeOK();
  return res.json();
}

/**
 * Firefox quirk: page.goto (waitUntil: "load") can throw "NS_BINDING_ABORTED;
 * maybe frame was detached?" right after a JS-driven navigation, even though
 * the page has actually landed. The direct-API probes hit this on the first
 * goto of a describe block; retry a bounded number of times and fall back to
 * a "commit" wait (the document is loaded by the time the navigation commits).
 */
export async function safeGoto(
  page: Page,
  path: string,
  attempts = 4,
): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    try {
      await page.goto(path, { waitUntil: 'load' });
      return;
    } catch (e) {
      const msg = String((e as Error)?.message ?? e);
      const retriable =
        /NS_BINDING_ABORTED|detached|aborted|Target page/i.test(msg);
      if (!retriable || i === attempts - 1) {
        // Final attempt: use commit — the URL change is enough for the
        // assertions that follow (they wait on visible content themselves).
        await page.goto(path, { waitUntil: 'commit' });
        return;
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  }
}
