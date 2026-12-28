import { test, expect, type APIRequestContext, type Page, type BrowserContext } from '@playwright/test';
import { createAccount, createProject, importSource, safeGoto } from './helpers';

/**
 * Task 5 — sandbox payments: UI activation of a plan, duplicate-confirm guard,
 * failed simulation keeps the FREE plan, IDOR already covered in isolation.
 *
 * NOTE: no webhook endpoint exists in the codebase (env
 * PAYMENTS_WEBHOOK_BASE_URL is set but no route is wired) — documented as a
 * blocker. "Confirm" simulates the provider callback locally; no real money.
 */

test.describe('sandbox billing (UI + API)', () => {
  let context: BrowserContext;
  let page: Page;
  let request: APIRequestContext;
  let acc: Awaited<ReturnType<typeof createAccount>>;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext();
    page = await context.newPage();
    request = context.request;
    acc = await createAccount(request, 'billing');
    // createAccount signs in through the API and the browser shares that
    // session cookie (context.request and the page use one cookie jar), so
    // the browser is already authenticated. A second UI sign-in would add a
    // 2nd auth request to better-auth's 3-per-10s window and risk a 429, so
    // go straight to the guarded app.
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/dashboard/);
  });

  test.afterAll(async () => {
    await context.close();
  });

  test('pricing page shows FREE plan and test-mode disclosure', async () => {
    await safeGoto(page, '/pricing');
    await expect(page.getByRole('heading', { name: 'Подписка' })).toBeVisible();
    // Current plan badge. The header line renders "Текущий тариф:" (with a
    // colon) while each tier card's "is current" badge is "Текущий тариф"
    // without it — the colon disambiguates the header from the tier cards.
    await expect(
      page.locator('text=Текущий тариф:').locator('..').getByText('FREE', { exact: true }),
    ).toBeVisible();
    // Test mode disclosure card.
    await expect(
      page.getByText(/Тестовый режим: реальные деньги не списываются/),
    ).toBeVisible();
  });

  test('PRO activation via test payment (UI button)', async () => {
    // Click the PRO card's activation button.
    const proCard = page.locator('.cc-card').filter({ hasText: 'PRO' });
    await proCard
      .getByRole('button', { name: 'Активировать тестовым платежом' })
      .click();
    await expect(
      page.getByText('Тестовый платёж записан — тариф активирован.'),
    ).toBeVisible();

    // After refetch, the current plan badge must be PRO and status ACTIVE.
    // Use the colon form so it matches only the header line, not the tier
    // card's "is current" badge (which also reads "Текущий тариф").
    const currentLine = page.locator('text=Текущий тариф:').locator('..');
    await expect(currentLine.getByText('PRO', { exact: true })).toBeVisible();
    await expect(currentLine.getByText('ACTIVE', { exact: true })).toBeVisible();
  });

  test('API: duplicate confirm returns 409 ALREADY_SETTLED', async () => {
    // Create a new payment, settle it, then try to settle again.
    const co = await request.post(`/api/workspace/${acc.workspaceId}/billing`, {
      data: { action: 'checkout', plan: 'PRO' },
    });
    expect(co.status()).toBe(200);
    const { payment } = await co.json();

    const ok = await request.post(
      `/api/workspace/${acc.workspaceId}/billing`,
      { data: { action: 'confirm', paymentId: payment.id, simulate: 'success' } },
    );
    expect(ok.status()).toBe(200);
    expect((await ok.json()).plan).toBe('PRO');

    const dup = await request.post(
      `/api/workspace/${acc.workspaceId}/billing`,
      { data: { action: 'confirm', paymentId: payment.id, simulate: 'success' } },
    );
    expect(dup.status()).toBe(409);
    expect((await dup.json()).code).toBe('ALREADY_SETTLED');
  });

  test('API: failed simulation keeps the plan but marks the payment failed', async () => {
    const co = await request.post(`/api/workspace/${acc.workspaceId}/billing`, {
      data: { action: 'checkout', plan: 'TEAM' },
    });
    const { payment } = await co.json();

    const failed = await request.post(
      `/api/workspace/${acc.workspaceId}/billing`,
      { data: { action: 'confirm', paymentId: payment.id, simulate: 'fail' } },
    );
    expect(failed.status()).toBe(200);

    // Plan must remain PRO from the previous activation — failed pay did
    // not downgrade or switch to TEAM.
    const billing = await request.get(`/api/workspace/${acc.workspaceId}/billing`);
    expect((await billing.json()).plan).toBe('PRO');

    // Settling the failed payment afterwards must be rejected (not pending).
    const dup = await request.post(
      `/api/workspace/${acc.workspaceId}/billing`,
      { data: { action: 'confirm', paymentId: payment.id, simulate: 'success' } },
    );
    expect(dup.status()).toBe(409);
    expect((await dup.json()).code).toBe('ALREADY_SETTLED');
  });

  test('API: unknown plan is rejected', async () => {
    const co = await request.post(`/api/workspace/${acc.workspaceId}/billing`, {
      data: { action: 'checkout', plan: 'EMPEROR' },
    });
    expect(co.status()).toBe(400);
    expect((await co.json()).code).toBe('INVALID_INPUT');
  });
});

/**
 * Task 6 — semantic extraction gating (no real BYOK keys; keys never logged).
 * FREE plan → 403 SEMANTIC_NOT_IN_PLAN. Real BYOK verification is
 * owner-driven: POST /credentials (encrypted at rest, redacted view) +
 * extract?mode=semantic&credentialId=… — see SEMANTIC.md in the report.
 */
test.describe('semantic extraction gating (API, FREE plan)', () => {
  test('semantic extract on FREE plan is blocked with 403', async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const acc = await createAccount(request, 'semantic');
    const projectId = await createProject(
      request,
      acc.workspaceId,
      'Semantic gate project',
    );
    await importSource(
      request,
      acc.workspaceId,
      projectId,
      'Decision: Модель = Claude',
    );

    const res = await request.post(
      `/api/workspace/${acc.workspaceId}/projects/${projectId}/context/extract?mode=semantic`,
    );
    expect(res.status()).toBe(403);
    expect((await res.json()).code).toBe('SEMANTIC_NOT_IN_PLAN');

    // Deterministic extraction still works on the same project.
    const det = await request.post(
      `/api/workspace/${acc.workspaceId}/projects/${projectId}/context/extract?mode=deterministic`,
    );
    expect(det.status()).toBe(200);
    expect((await det.json()).mode).toBe('deterministic');

    await request.dispose();
  });

  test('semantic extract without sources → 409 NO_SOURCES', async ({ playwright }) => {
    const request = await playwright.request.newContext();
    const acc = await createAccount(request, 'no-sem-src');
    const projectId = await createProject(
      request,
      acc.workspaceId,
      'Empty project',
    );

    const res = await request.post(
      `/api/workspace/${acc.workspaceId}/projects/${projectId}/context/extract?mode=semantic`,
    );
    expect(res.status()).toBe(409);
    expect((await res.json()).code).toBe('NO_SOURCES');

    await request.dispose();
  });
});
