/**
 * Favourites Module E2E Tests
 *
 * Tests favourites functionality - star tasks and view cross-space favourites.
 *
 * Run with: npm run test:e2e -- favourites
 */
import { test, expect, electronUtils } from '@e2e/fixtures/electron';

test('favourites: star task and verify in favourites list', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Find inbox pane and create a task
  const inboxPane = window.locator('[data-pane-id]').filter({ hasText: 'Inbox' });
  const taskInput = inboxPane.locator('input[placeholder*="task"]');
  await taskInput.click();
  await taskInput.fill('Test Favourite Task');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify task created
  const task = inboxPane.locator('[data-testid="task-row"]').filter({ hasText: 'Test Favourite Task' });
  await expect(task).toBeVisible();

  // Hover and click star button
  await task.hover();
  await window.waitForTimeout(200);
  const starButton = task.locator('button[title*="favourites"]');
  await starButton.click();
  await window.waitForTimeout(300);

  // Verify starred (amber class)
  await expect(starButton).toHaveClass(/text-amber-400/);
  await window.screenshot({ path: 'test-results/favourites-starred.png' });

  // Open favourites overlay and verify task is there
  await window.keyboard.press('Meta+Shift+f');
  await window.waitForTimeout(500);

  const favouritesDialog = window.locator('[role="dialog"]').filter({ hasText: 'Favourites' });
  await expect(favouritesDialog).toBeVisible();
  await expect(favouritesDialog.locator('text=Test Favourite Task')).toBeVisible();

  await window.screenshot({ path: 'test-results/favourites-dialog.png' });
});
