import { test, expect, type APIRequestContext } from '@playwright/test';
import { createAccount, createProject, importSource } from './helpers';

/**
 * Task 3 — data isolation between two test accounts.
 *
 * Two fresh API accounts, each with their own personal workspace. B must not
 * be able to read or write A's data:
 *   - unauthenticated            → 401 UNAUTHORIZED
 *   - non-member on A workspace  → 404 WORKSPACE_NOT_FOUND (no existence leak)
 *   - B sees only B's data in GET /api/workspace
 *   - cross-workspace billing confirm → 404 PAYMENT_NOT_FOUND (IDOR guard)
 */

test.describe('cross-account data isolation', () => {
  let reqA: APIRequestContext;
  let reqB: APIRequestContext;
  let reqNoAuth: APIRequestContext;
  let accA: Awaited<ReturnType<typeof createAccount>>;
  let accB: Awaited<ReturnType<typeof createAccount>>;

  test.beforeAll(async ({ playwright }) => {
    reqA = await playwright.request.newContext();
    reqB = await playwright.request.newContext();
    reqNoAuth = await playwright.request.newContext();
    // Each context: unique e-mail → unique workspace.
    accA = await createAccount(reqA, 'iso-a');
    accB = await createAccount(reqB, 'iso-b');
  });

  test.afterAll(async () => {
    await Promise.all([reqA.dispose(), reqB.dispose(), reqNoAuth.dispose()]);
  });

  test('unauthenticated requests are rejected with 401', async () => {
    const res = await reqNoAuth.get(
      `/api/workspace/${accA.workspaceId}/projects`,
    );
    expect(res.status()).toBe(401);
    const body = await res.json();
    expect(body.code).toBe('UNAUTHORIZED');
  });

  test('B cannot list/create projects in A workspace (404, no leak)', async () => {
    const list = await reqB.get(`/api/workspace/${accA.workspaceId}/projects`);
    expect(list.status()).toBe(404);
    expect((await list.json()).code).toBe('WORKSPACE_NOT_FOUND');

    const create = await reqB.post(
      `/api/workspace/${accA.workspaceId}/projects`,
      { data: { name: 'Hijack', goal: 'must fail' } },
    );
    expect(create.status()).toBe(404);
    expect((await create.json()).code).toBe('WORKSPACE_NOT_FOUND');
  });

  test('B cannot export / extract / read memory of A project', async () => {
    const projectA = await createProject(reqA, accA.workspaceId, 'A secret project');
    await importSource(reqA, accA.workspaceId, projectA, 'Decision: Секрет = только у A');

    const exportA = await reqB.post(
      `/api/workspace/${accA.workspaceId}/projects/${projectA}/export`,
      { data: { target: 'universal', format: 'md' } },
    );
    expect([403, 404]).toContain(exportA.status());
    expect(await exportA.text()).not.toContain('Секрет');

    const extractA = await reqB.post(
      `/api/workspace/${accA.workspaceId}/projects/${projectA}/context/extract?mode=deterministic`,
    );
    expect([403, 404]).toContain(extractA.status());

    const memA = await reqB.get(
      `/api/workspace/${accA.workspaceId}/projects/${projectA}/memory`,
    );
    expect([403, 404]).toContain(memA.status());
  });

  test('B sees only its own data; A sees its own', async () => {
    const projectB = await createProject(reqB, accB.workspaceId, 'B own project');
    await importSource(reqB, accB.workspaceId, projectB, 'Decision: Бета = только у B');

    const listB = await reqB.get(`/api/workspace/${accB.workspaceId}/projects`);
    const bodyB = await listB.json();
    const namesB = (bodyB.projects as { name: string }[]).map((p) => p.name);
    expect(namesB).toContain('B own project');
    expect(namesB).not.toContain('A secret project');

    // B's personal workspace (GET /api/workspace) is not A's. Read the body
    // once; the endpoint returns the workspace at the top level ({id, ...}).
    const wsB = await reqB.get('/api/workspace');
    const wsBBody = await wsB.json();
    const wsBId = wsBBody.id ?? wsBBody.workspace?.id;
    expect(wsBId).not.toBe(accA.workspaceId);

    // A's list must contain A's project, not B's. The service is correct, but
    // a transient empty/failed GET has flaked this assertion, so assert the
    // status and do a bounded retry (not an unbounded loop) before reading.
    let listA = await reqA.get(`/api/workspace/${accA.workspaceId}/projects`);
    for (let attempt = 0; attempt < 3 && listA.status() !== 200; attempt += 1) {
      await new Promise((r) => setTimeout(r, 1000));
      listA = await reqA.get(`/api/workspace/${accA.workspaceId}/projects`);
    }
    expect(listA.status(), 'GET A projects should be 200').toBe(200);
    const bodyA = await listA.json();
    const namesA = (bodyA.projects as { name: string }[]).map((p) => p.name);
    expect(namesA).toContain('A secret project');
    expect(namesA).not.toContain('B own project');
  });

  test('cross-workspace billing confirm is rejected (IDOR guard)', async () => {
    // A creates a pending payment in A's workspace.
    const co = await reqA.post(
      `/api/workspace/${accA.workspaceId}/billing`,
      { data: { action: 'checkout', plan: 'PRO' } },
    );
    expect(co.status()).toBe(200);
    const { payment } = await co.json();
    expect(payment.id).toBeTruthy();

    // B tries to settle it via B's own workspace endpoint.
    const cross = await reqB.post(
      `/api/workspace/${accB.workspaceId}/billing`,
      { data: { action: 'confirm', paymentId: payment.id, simulate: 'success' } },
    );
    expect(cross.status()).toBe(404);
    expect((await cross.json()).code).toBe('PAYMENT_NOT_FOUND');

    // A's payment must still be pending — settlement only happened via A.
    const billingA = await reqA.get(`/api/workspace/${accA.workspaceId}/billing`);
    const bA = await billingA.json();
    expect(bA.plan).toBe('FREE');
  });

  test('credentials of A workspace are invisible to B', async () => {
    const listA = await reqA.get(`/api/workspace/${accA.workspaceId}/credentials`);
    expect(listA.ok()).toBeTruthy();
    expect(
      ((await listA.json()).credentials ?? []).length,
    ).toBe(0);

    const listB = await reqB.get(`/api/workspace/${accA.workspaceId}/credentials`);
    expect([403, 404]).toContain(listB.status());
  });
});
