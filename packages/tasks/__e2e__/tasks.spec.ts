/**
 * Tasks E2E Tests (Unified Tasks Module)
 *
 * Tests embedded task operations: create, complete, archive.
 * The unified module surfaces top 5 active tasks; completed tasks
 * move to "done" and are no longer surfaced.
 */
import { test, expect, electronUtils } from '@e2e/fixtures/electron';

test('tasks: create, complete, archive, reorder in embedded view', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  const taskInput = window.locator('input[placeholder*="Add a task"]').first();
  const tasks = window.locator('[data-testid="task-row"]');

  // === CREATE TASKS ===
  const taskNames = ['Task A', 'Task B', 'Task C'];
  for (const name of taskNames) {
    await taskInput.click();
    await taskInput.fill(name);
    await window.keyboard.press('Enter');
    await window.waitForTimeout(200);
  }

  // Verify 3 tasks created
  await expect(tasks).toHaveCount(3);
  await window.screenshot({ path: 'test-results/tasks-01-created.png' });

  // === REORDER TASKS ===
  // Drag Task A below Task C using drag handle
  const taskA = tasks.filter({ hasText: 'Task A' });
  const taskC = tasks.filter({ hasText: 'Task C' });
  const dragHandleA = taskA.locator('[data-testid="drag-handle"]');

  const handleBox = await dragHandleA.boundingBox();
  const taskCBox = await taskC.boundingBox();

  if (handleBox && taskCBox) {
    const startX = handleBox.x + handleBox.width / 2;
    const startY = handleBox.y + handleBox.height / 2;
    const endY = taskCBox.y + taskCBox.height + 10;

    await window.mouse.move(startX, startY);
    await window.mouse.down();
    await window.mouse.move(startX, startY + 10, { steps: 5 });
    await window.waitForTimeout(50);
    await window.mouse.move(startX, endY, { steps: 20 });
    await window.waitForTimeout(100);
    await window.mouse.up();
    await window.waitForTimeout(500);
  }

  await window.screenshot({ path: 'test-results/tasks-02-reordered.png' });

  // === COMPLETE A TASK ===
  // Click checkbox on Task B - it should disappear from surfaced view (moved to done)
  const taskB = tasks.filter({ hasText: 'Task B' });
  const checkboxB = taskB.locator('button[role="checkbox"]');
  await checkboxB.click();
  await window.waitForTimeout(300);

  // Task B should no longer be visible (done tasks aren't surfaced)
  await expect(tasks).toHaveCount(2);
  await expect(taskB).not.toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-03-completed.png' });

  // === ARCHIVE A TASK ===
  const taskAAfter = tasks.filter({ hasText: 'Task A' });
  await taskAAfter.hover();
  await window.waitForTimeout(100);
  await taskAAfter.locator('button[title="Archive task"]').click();
  await window.waitForTimeout(300);

  // Verify only 1 task remains (Task C)
  await expect(tasks).toHaveCount(1);
  await expect(taskAAfter).not.toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-04-archived.png' });
});

test('tasks: isolated to their own space', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Create Space 2 and add a task
  await window.locator('text=New space').click();
  await window.waitForTimeout(1000);

  const space2Pane = window.locator('[data-pane-id]').filter({ hasText: 'Space 2' });
  const space2Input = space2Pane.locator('input[placeholder*="task"]');
  await space2Input.click();
  await space2Input.fill('Space 2 task');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify task is in Space 2, NOT in Inbox
  const space2Task = space2Pane.locator('[data-testid="task-row"]').filter({ hasText: 'Space 2 task' });
  await expect(space2Task).toBeVisible();

  const inboxPane = window.locator('[data-pane-id]').filter({ hasText: 'Inbox' });
  const inboxTask = inboxPane.locator('[data-testid="task-row"]').filter({ hasText: 'Space 2 task' });
  await expect(inboxTask).not.toBeVisible();
});

// =============================================================================
// Unified Tasks Module Tests (Kanban + Cross-view)
// =============================================================================

test('unified tasks: kanban board and status columns', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view first (prevents drill-in behavior)
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Find add tab button in Inbox pane
  const addTabBtn = window.locator('[data-testid="add-tab-button"]').first();
  await addTabBtn.click();
  await window.waitForTimeout(300);

  // Click "Tasks" in the popover to open Kanban board
  await window.locator('[role="dialog"] button:has-text("Tasks")').click();
  await window.waitForTimeout(500);

  // Verify Kanban board opened (in floating window)
  const kanbanView = window.locator('[data-testid="tasks-kanban-view"]');
  await expect(kanbanView).toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-kanban-opened.png' });

  // Verify all 4 columns exist
  await expect(window.locator('[data-testid="kanban-column-inbox"]')).toBeVisible();
  await expect(window.locator('[data-testid="kanban-column-todo"]')).toBeVisible();
  await expect(window.locator('[data-testid="kanban-column-in-progress"]')).toBeVisible();
  await expect(window.locator('[data-testid="kanban-column-done"]')).toBeVisible();

  // Create a task in the Todo column
  const todoInput = window.locator('[data-testid="kanban-add-todo"]');
  await todoInput.click();
  await todoInput.fill('Kanban Task 1');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify task appears in Todo column
  const todoColumn = window.locator('[data-testid="kanban-column-todo"]');
  await expect(todoColumn.locator('[data-testid="kanban-card"]').filter({ hasText: 'Kanban Task 1' })).toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-kanban-task-created.png' });
});

test('unified tasks: cross-view sync (embedded → kanban)', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // === Step 1: Create task in embedded view ===
  const embeddedInput = window.locator('input[placeholder*="Add a task"]').first();
  await embeddedInput.click();
  await embeddedInput.fill('Cross-View Task');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);
  await window.screenshot({ path: 'test-results/tasks-cross-01-embedded.png' });

  // === Step 2: Open Kanban board ===
  const addTabBtn = window.locator('[data-testid="add-tab-button"]').first();
  await addTabBtn.click();
  await window.waitForTimeout(300);
  await window.locator('[role="dialog"] button:has-text("Tasks")').click();
  await window.waitForTimeout(500);

  // === Step 3: Verify task created in embedded view appears in Kanban ===
  const inboxColumn = window.locator('[data-testid="kanban-column-inbox"]');
  const kanbanTask = inboxColumn.locator('[data-testid="kanban-card"]').filter({ hasText: 'Cross-View Task' });
  await expect(kanbanTask).toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-cross-02-kanban.png' });
});

test('unified tasks: drag between kanban columns', async ({ window }) => {
  await electronUtils.waitForAppReady(window);

  // Switch to panes view
  await window.locator('.bg-muted\\/50 button').nth(1).click();
  await window.waitForTimeout(500);

  // Open Kanban board
  const addTabBtn = window.locator('[data-testid="add-tab-button"]').first();
  await addTabBtn.click();
  await window.waitForTimeout(300);
  await window.locator('[role="dialog"] button:has-text("Tasks")').click();
  await window.waitForTimeout(500);

  // Create a task in Inbox column
  const inboxInput = window.locator('[data-testid="kanban-add-inbox"]');
  await inboxInput.click();
  await inboxInput.fill('Drag Me Task');
  await window.keyboard.press('Enter');
  await window.waitForTimeout(300);

  // Verify task is in Inbox
  const inboxColumn = window.locator('[data-testid="kanban-column-inbox"]');
  const todoColumn = window.locator('[data-testid="kanban-column-todo"]');
  const taskCard = inboxColumn.locator('[data-testid="kanban-card"]').filter({ hasText: 'Drag Me Task' });
  await expect(taskCard).toBeVisible();
  await window.screenshot({ path: 'test-results/tasks-kanban-drag-01-before.png' });

  // Get bounding boxes for drag
  const cardBox = await taskCard.boundingBox();
  const todoBox = await todoColumn.boundingBox();

  if (cardBox && todoBox) {
    const startX = cardBox.x + cardBox.width / 2;
    const startY = cardBox.y + cardBox.height / 2;
    const endX = todoBox.x + todoBox.width / 2;
    const endY = todoBox.y + 100; // Drop in the middle of Todo column

    // Perform drag
    await window.mouse.move(startX, startY);
    await window.mouse.down();
    await window.waitForTimeout(100);
    await window.mouse.move(startX + 20, startY, { steps: 5 }); // Small movement to activate drag
    await window.mouse.move(endX, endY, { steps: 20 });
    await window.waitForTimeout(100);
    await window.mouse.up();
    await window.waitForTimeout(500);
  }

  await window.screenshot({ path: 'test-results/tasks-kanban-drag-02-after.png' });

  // Verify task moved to Todo column
  const taskInTodo = todoColumn.locator('[data-testid="kanban-card"]').filter({ hasText: 'Drag Me Task' });
  await expect(taskInTodo).toBeVisible();

  // Verify task is no longer in Inbox
  const taskInInbox = inboxColumn.locator('[data-testid="kanban-card"]').filter({ hasText: 'Drag Me Task' });
  await expect(taskInInbox).not.toBeVisible();
});
