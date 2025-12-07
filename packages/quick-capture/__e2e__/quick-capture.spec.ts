/**
 * Quick Capture E2E Test
 *
 * Tests the quick capture overlay for rapid task creation.
 *
 * Run with: npm run test:e2e -- quick-capture
 */
import { test, expect, electronUtils } from '@e2e/fixtures/electron';

test('quick capture: open overlay, create task in selected space', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Reset navigation to root
  await window.keyboard.press('Escape');
  await window.keyboard.press('Escape');
  await window.waitForTimeout(500);

  // Switch to panes view to verify task creation
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Open quick capture overlay with keyboard shortcut
  await window.keyboard.press('Meta+Shift+C');
  await window.waitForTimeout(300);

  // Verify overlay is visible
  const overlay = window.locator('text=Quick Capture').first();
  await expect(overlay).toBeVisible();
  await window.screenshot({ path: 'test-results/quick-capture-01-opened.png' });

  // Verify space selector shows Inbox (most recently active space)
  const spaceSelector = window.locator('button:has(span:text("Inbox"))');
  await expect(spaceSelector).toBeVisible();

  // Type task content
  const taskInput = window.locator('input[placeholder*="What needs to be done?"]');
  await taskInput.fill('Quick captured task');
  await window.waitForTimeout(200);

  // Press Enter to create task
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify "Just added" feedback appears
  const justAdded = window.locator('text=Just added:');
  await expect(justAdded).toBeVisible();
  await window.screenshot({ path: 'test-results/quick-capture-02-task-added.png' });

  // Close overlay
  await window.keyboard.press('Escape');
  await window.waitForTimeout(300);

  // Verify task was created in Inbox pane
  // The Inbox status group auto-expands when tasks arrive
  const inboxPane = window.locator('[data-pane-id]').filter({ hasText: 'Inbox' });
  const createdTask = inboxPane.locator('[data-testid="task-row"]').filter({ hasText: 'Quick captured task' });
  await expect(createdTask).toBeVisible();
  await window.screenshot({ path: 'test-results/quick-capture-03-task-in-inbox.png' });
});
