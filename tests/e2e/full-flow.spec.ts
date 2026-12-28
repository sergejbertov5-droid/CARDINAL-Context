import { test, expect } from '@playwright/test';
import { uniqueEmail } from './helpers';

/**
 * Task 1 — full user scenario in the browser: register → dashboard → project →
 * source import → deterministic extraction → memory → context export.
 *
 * Registration is done in the UI (authClient.signUp.email + redirect to
 * /dashboard). The rest mixes UI (tabs, forms, export preview) with API
 * requests on the same authenticated page (page.request shares cookies).
 */

const TEST_SOURCE = [
  'Заметки по проекту CARDINAL',
  'Decision: База данных = PostgreSQL',
  'Decision: Фронтенд = Next.js',
  '- [ ] Реализовать экспорт контекста',
  '- [x] Подключить Prisma',
  'TODO: Настроить Railway deployment',
].join('\n');

test.describe('full user flow', () => {
  test('register → project → import → extract → export', async ({
    page,
    context,
  }) => {
    test.setTimeout(90_000);
    const request = context.request;
    const email = uniqueEmail('flow');

    // ---- 1. Register via UI -------------------------------------------------
    await page.goto('/register');
    await page.getByPlaceholder('Ada Lovelace').fill('E2E Flow');
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('At least 8 characters').fill('Test1234!');
    await page
      .getByRole('button', { name: 'Создать аккаунт' })
      .click();

    // After signUp the page hard-redirects to /dashboard (window.location.href).
    await expect(page).toHaveURL(/\/dashboard/);

    // ---- 2. Create a project -------------------------------------------------
    await expect(page.getByRole('heading', { name: 'Панель' })).toBeVisible();
    await page.getByPlaceholder('Payment service').fill('E2E Flow project');
    await page
      .getByRole('button', { name: 'Создать', exact: true })
      .click();
    await expect(page.getByText('E2E Flow project')).toBeVisible();

    const ws = await request.get('/api/workspace');
    expect(ws.ok()).toBeTruthy();
    const wsBody = await ws.json();
    const workspaceId = String(wsBody?.id ?? wsBody?.workspace?.id);
    const projects = await request.get(
      `/api/workspace/${workspaceId}/projects`,
    );
    const list = await projects.json();
    const project = (list.projects as { id: string; name: string }[]).find(
      (p) => p.name === 'E2E Flow project',
    );
    expect(project, 'project created from the dashboard must exist in the API').toBeTruthy();

    // ---- 3. Import a source through the UI -----------------------------------
    await page.goto(`/projects/${project!.id}`);
    await expect(page.getByRole('heading', { name: 'E2E Flow project' })).toBeVisible();
    await page
      .getByRole('button', { name: 'Источники', exact: true })
      .click();

    // The Sources tab has two "Импорт" buttons (text source + MVP backup);
    // the text form is the one whose card is headed "Импорт текста источника".
    const importCard = page.getByRole('heading', { name: 'Импорт текста источника' }).locator('..');
    await importCard.getByPlaceholder('chatgpt / claude / …').fill('web');
    await importCard.locator('textarea').first().fill(TEST_SOURCE);
    await importCard
      .getByRole('button', { name: 'Импорт', exact: true })
      .first()
      .click();

    await expect(page.getByText('Результат импорта')).toBeVisible();
    // addSource materializes decisions/tasks at import — the result box must
    // show the two parsed decisions ("2 новых решений").
    const resultBox = page.locator('text=Результат импорта').locator('..');
    await expect(resultBox.locator('span').first()).toHaveText('2 новых решений');

    // ---- 4. Deterministic extraction + memory (API on the same session) ------
    const extract = await request.post(
      `/api/workspace/${workspaceId}/projects/${project!.id}/context/extract?mode=deterministic`,
    );
    expect(extract.status()).toBe(200);
    const exBody = await extract.json();
    expect(exBody.mode).toBe('deterministic');
    expect(exBody.provider).toBe('local');
    expect(exBody.added.length).toBeGreaterThan(0);
    expect(exBody.sourcesScanned).toBeGreaterThanOrEqual(1);

    const mem = await request.get(
      `/api/workspace/${workspaceId}/projects/${project!.id}/memory`,
    );
    expect(mem.ok()).toBeTruthy();
    const memBody = await mem.json();
    expect(
      memBody.memory.length,
      'deterministic extraction must persist MemoryEntry rows',
    ).toBeGreaterThan(0);
    // Markdown checkbox lines ("- [ ] …") are materialized as Project.tasks at
    // import time — they never become memory entries. The deterministic
    // extractor persists `TODO:`-prefixed lines, so the memory assertion
    // targets that line instead.
    const texts = memBody.memory.map((m: { text: string }) => m.text);
    expect(texts.some((t: string) => t.includes('Настроить Railway deployment'))).toBe(true);

    // ---- 5. Export context through the UI ------------------------------------
    await page
      .getByRole('button', { name: 'Экспорт', exact: true })
      .click();
    await expect(
      page.getByRole('heading', { name: 'Экспорт контекста' }),
    ).toBeVisible();
    await page
      .getByRole('button', { name: 'Сформировать', exact: true })
      .click();

    // Preview card appears (default options: universal / standard / md). The
    // generated markdown must contain the parsed decision.
    const preview = page.locator('pre').filter({ hasText: 'PostgreSQL' });
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('База данных: PostgreSQL');

    // Download control is a link (Button as="a") with a relative attachment URL.
    const download = page.getByRole('link', { name: 'Скачать', exact: true });
    await expect(download).toBeVisible();
    const href = await download.getAttribute('href');
    expect(href).toContain('/export?');
    expect(href).toContain('target=universal');

    // ---- 6. Exported text sanity (API) ----------------------------------------
    const exported = await request.post(
      `/api/workspace/${workspaceId}/projects/${project!.id}/export`,
      { data: { target: 'universal', volume: 'full', format: 'md' } },
    );
    expect(exported.ok()).toBeTruthy();
    const exp = await exported.json();
    expect(typeof exp.content).toBe('string');
    expect(exp.content).toContain('PostgreSQL');
    expect(exp.content.toLowerCase()).toContain('decision');
  });
});
