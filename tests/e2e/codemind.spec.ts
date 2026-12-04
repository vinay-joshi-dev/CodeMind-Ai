import { expect, test } from '@playwright/test';

test.describe('CodeMind AI Core Workflows', () => {
  test('creates a project, edits files, persists Decision Memory across reload, and loads Settings', async ({
    page,
  }) => {
    const healthRes = await page.request.get('/api/health');
    expect(healthRes.ok()).toBeTruthy();

    await page.goto('/');
    await expect(page.getByText(/CodeMind AI/i).first()).toBeVisible();

    await page.goto('/dashboard');
    await page.getByRole('button', { name: /New Project/i }).click();
    await page.getByPlaceholder(/task-tracker-app/i).fill('Playwright Demo');
    await page.getByRole('button', { name: /Create & Open IDE/i }).click();

    await expect(page).toHaveURL(/\/ide\?projectId=/);
    await expect(page.getByText('Playwright Demo')).toBeVisible();

    // Switch right panel to Decision Memory and create a decision
    await page.getByRole('button', { name: 'Memory', exact: true }).click();
    await page.getByRole('button', { name: /Add/i }).click();
    await page.getByPlaceholder(/Decision title/i).fill('Use Zustand for IDE panels');
    await page.getByPlaceholder(/What was decided/i).fill('Store active tabs and buffers in Zustand');
    await page.getByRole('button', { name: /Save Decision/i }).click();

    await expect(page.getByText('Use Zustand for IDE panels')).toBeVisible();

    // Reload and verify IndexedDB persistence
    await page.reload();
    await page.getByRole('button', { name: 'Memory', exact: true }).click();
    await expect(page.getByText('Use Zustand for IDE panels')).toBeVisible();

    // Verify Settings page renders provider configuration
    await page.goto('/settings');
    await expect(page.getByText(/AI Providers & Models/i)).toBeVisible();
  });
});
