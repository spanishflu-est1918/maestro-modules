/**
 * Inbox Module E2E Tests
 *
 * Tests inbox functionality - capture tasks and move to other spaces.
 *
 * Run with: npm run test:e2e -- inbox
 */
import { test, expect, electronUtils } from '@e2e/fixtures/electron';

test('inbox: create task and move to another space', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Create a new space to move task to
  await window.locator('text=New space').click();
  await window.waitForTimeout(1000);

  // Find inbox pane and create a task
  const inboxPane = window.locator('[data-pane-id]').filter({ hasText: 'Inbox' });
  const taskInput = inboxPane.locator('input[placeholder*="Create issue"]');
  await taskInput.click();
  await taskInput.fill('Task to move');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify task created
  const task = inboxPane.locator('[data-testid="task-row"]').filter({ hasText: 'Task to move' });
  await expect(task).toBeVisible();

  // Hover on task using mouse.move to reveal action buttons
  const taskBox = await task.boundingBox();
  if (taskBox) {
    await window.mouse.move(taskBox.x + taskBox.width / 2, taskBox.y + taskBox.height / 2);
  }
  await window.waitForTimeout(300);

  // Click the more options button (dropdown trigger)
  const moreButton = task.locator('[data-testid="task-more-options"]');
  await moreButton.click();
  await window.waitForTimeout(300);
  await window.screenshot({ path: 'test-results/inbox-dropdown-menu.png' });

  // Hover on "Move to..." submenu trigger
  const moveToTrigger = window.locator('[data-testid="move-to-trigger"]');
  await moveToTrigger.hover();
  await window.waitForTimeout(300);

  // Click on Space 2
  const space2Option = window.locator('[data-testid="move-to-space-2"]');
  await space2Option.click();
  await window.waitForTimeout(300);

  // Verify task moved - no longer in inbox
  await expect(task).not.toBeVisible();

  // Verify task is in Space 2
  const space2Pane = window.locator('[data-pane-id]').filter({ hasText: 'Space 2' });
  const movedTask = space2Pane.locator('[data-testid="task-row"]').filter({ hasText: 'Task to move' });
  await expect(movedTask).toBeVisible();

  await window.screenshot({ path: 'test-results/inbox-moved.png' });
});
