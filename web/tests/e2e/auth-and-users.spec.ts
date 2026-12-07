import { expect, test } from '@playwright/test';

test.describe('Enterprise Admin Portal E2E', () => {
  test('renders login page and navigates protected routes when unauthenticated', async ({
    page,
  }) => {
    await page.goto('/users');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('heading', { name: /sign in/i })).toBeVisible();
  });

  test('logs in as seeded admin and views User Management when API is running', async ({
    page,
  }) => {
    await page.goto('/login');
    await page.getByLabel(/email address/i).fill('admin@enterprise.local');
    await page.getByLabel(/password/i).fill('Admin@123456');
    await page.getByRole('button', { name: /sign in/i }).click();

    await expect(page).toHaveURL(/\/$/);
    await page.getByRole('link', { name: /user management/i }).click();
    await expect(page).toHaveURL(/\/users/);
    await expect(page.getByText('admin@enterprise.local')).toBeVisible();
  });
});
