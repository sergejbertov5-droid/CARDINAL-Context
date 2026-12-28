import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { createAccount, uniqueEmail, safeGoto } from './helpers';

/**
 * Task 2 — mobile layout, navigation, forms, localization and UI error states.
 * One shared API account; UI login tests create their own via the UI.
 */

async function loggedInBrowser(
  context: BrowserContext,
  page: Page,
): Promise<void> {
  // createAccount signs in through the API and the browser shares that
  // session cookie (context.request and the page use one cookie jar), so the
  // browser is already authenticated. A second UI sign-in would add a 2nd
  // auth request to better-auth's 3-per-10s window and risk a 429, so go
  // straight to the guarded app.
  await createAccount(context.request, 'ui');
  await safeGoto(page, '/dashboard');
  await expect(page).toHaveURL(/\/dashboard/);
}

test.describe('mobile layout', () => {
  test('mobile top bar, horizontal nav, usable forms (375x812)', async ({
    context,
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await loggedInBrowser(context, page);

    // Mobile shell: top bar with Logo + "Выйти" + horizontal nav links.
    const topBar = page.locator('div.sm\\:hidden').first();
    await expect(topBar).toBeVisible();
    await expect(topBar.getByRole('button', { name: 'Выйти' })).toBeVisible();
    // Desktop sidebar must be hidden at mobile width.
    await expect(page.locator('aside').first()).toBeHidden();

    // Horizontal nav contains all five NAV entries.
    for (const label of ['Панель', 'Проекты', 'Тарифы', 'Аккаунт', 'Админ']) {
      await expect(topBar.getByRole('link', { name: label, exact: true })).toBeVisible();
    }

    // Navigation via the horizontal bar works.
    await topBar.getByRole('link', { name: 'Проекты', exact: true }).click();
    await expect(page).toHaveURL(/\/projects/);
    await topBar.getByRole('link', { name: 'Панель', exact: true }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Dashboard form is usable on the narrow viewport.
    await expect(page.getByPlaceholder('Payment service')).toBeVisible();
    await page.getByPlaceholder('Payment service').fill('Mobile project');
    await page
      .getByRole('button', { name: 'Создать', exact: true })
      .click();
    await expect(page.getByText('Mobile project')).toBeVisible();
  });
});

test.describe('desktop navigation & localization', () => {
  test('desktop sidebar nav + LANGUAGE toggle ru→en', async ({
    context,
    page,
  }) => {
    await loggedInBrowser(context, page);

    // Desktop sidebar visible, links work.
    const sidebar = page.locator('aside').first();
    await expect(sidebar).toBeVisible();
    for (const label of ['Панель', 'Проекты', 'Тарифы', 'Аккаунт', 'Админ']) {
      await expect(sidebar.getByRole('link', { name: label, exact: true })).toBeVisible();
    }

    // LANGUAGE toggle flips the whole UI to English.
    await sidebar.getByRole('button', { name: 'en', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
    // Nav labels switched too.
    await expect(sidebar.getByRole('link', { name: 'Pricing', exact: true })).toBeVisible();

    // Switch back to Russian.
    await sidebar.getByRole('button', { name: 'ru', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Панель' })).toBeVisible();
  });
});

test.describe('auth UI error states', () => {
  test('login with wrong password shows an error', async ({ page }) => {
    await page.goto('/register');
    const email = uniqueEmail('autherr');
    await page.getByPlaceholder('Ada Lovelace').fill('Auth Err');
    await page.getByPlaceholder('you@example.com').fill(email);
    await page.getByPlaceholder('At least 8 characters').fill('Test1234!');
    await page.getByRole('button', { name: 'Создать аккаунт' }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    // Sign out from the desktop sidebar (the landing page has no "Выйти").
    await page.locator('aside').getByRole('button', { name: 'Выйти', exact: true }).click();
    await expect(page).toHaveURL(/\/login/);

    // Wrong password on the same real account.
    await page.getByPlaceholder('you@example.com').first().fill(email);
    await page.getByPlaceholder('••••••••').first().fill('WrongPass99!');
    await page.getByRole('button', { name: 'Войти', exact: true }).first().click();
    await expect(
      page.locator('p.text-\\[var\\(--danger\\)\\]').first(),
    ).toBeVisible();
  });

  test('register with a duplicate e-mail shows an error', async ({
    context,
    page,
  }) => {
    const acc = await createAccount(context.request, 'dup');
    await page.goto('/register');
    await page.getByPlaceholder('Ada Lovelace').fill('Dup User');
    await page.getByPlaceholder('you@example.com').fill(acc.email);
    await page.getByPlaceholder('At least 8 characters').fill('Test1234!');
    await page.getByRole('button', { name: 'Создать аккаунт' }).click();
    await expect(
      page.locator('p.text-\\[var\\(--danger\\)\\]').first(),
    ).toBeVisible();
    // URL must stay on /register.
    await expect(page).toHaveURL(/\/register/);
  });
});

test.describe('admin guard', () => {
  test('non-admin sees "Вы не администратор."', async ({
    context,
    page,
  }) => {
    await loggedInBrowser(context, page);
    await safeGoto(page, '/admin');
    await expect(
      page.getByText('Вы не администратор.', { exact: true }),
    ).toBeVisible();
  });
});
