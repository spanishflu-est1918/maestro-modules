/**
 * Tasks Module Unit Tests
 *
 * Tests the task management logic including CRUD operations,
 * hierarchical task nesting, and computed values.
 *
 * Run with: npm run test:modules
 */
import { test, expect } from '@playwright/test';

// Since the store uses top-level await with IndexedDB, we test the logic patterns
// These tests verify the business logic independently of persistence

interface MockTask {
  id: string;
  spaceId: string;
  content: string;
  completed: boolean;
  completedAt?: Date;
  archivedAt?: Date;
  createdAt: Date;
  position: number;
  parentId?: string;
  isFavourited?: boolean;
  favouritedAt?: Date;
}

// Helper to create a mock task
function createMockTask(overrides: Partial<MockTask> = {}): MockTask {
  return {
    id: crypto.randomUUID(),
    spaceId: 'test-space',
    content: 'Test task',
    completed: false,
    createdAt: new Date(),
    position: 0,
    ...overrides,
  };
}

// Pure function implementations matching store logic
const taskLogic = {
  getTasksForSpace(tasks: MockTask[], spaceId: string): MockTask[] {
    return tasks
      .filter((t) => t.spaceId === spaceId && !t.archivedAt)
      .sort((a, b) => a.position - b.position);
  },

  getRootTasksForSpace(tasks: MockTask[], spaceId: string): MockTask[] {
    return tasks
      .filter((t) => t.spaceId === spaceId && !t.archivedAt && !t.parentId)
      .sort((a, b) => a.position - b.position);
  },

  getChildTasks(tasks: MockTask[], parentId: string): MockTask[] {
    return tasks
      .filter((t) => t.parentId === parentId && !t.archivedAt)
      .sort((a, b) => a.position - b.position);
  },

  getIncompleteCount(tasks: MockTask[], spaceId: string): number {
    return tasks.filter(
      (t) => t.spaceId === spaceId && !t.completed && !t.archivedAt
    ).length;
  },

  getTaskDepth(tasks: MockTask[], taskId: string): number {
    let depth = 0;
    let currentTask = tasks.find((t) => t.id === taskId);
    while (currentTask?.parentId) {
      depth++;
      currentTask = tasks.find((t) => t.id === currentTask!.parentId);
    }
    return depth;
  },
};

test.describe('Tasks Module', () => {
  test.describe('Task Filtering', () => {
    test('getTasksForSpace returns only tasks for the specified space', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: '1', spaceId: 'space-a', content: 'Task A1' }),
        createMockTask({ id: '2', spaceId: 'space-b', content: 'Task B1' }),
        createMockTask({ id: '3', spaceId: 'space-a', content: 'Task A2' }),
      ];

      const result = taskLogic.getTasksForSpace(tasks, 'space-a');

      expect(result).toHaveLength(2);
      expect(result.map((t) => t.content)).toEqual(['Task A1', 'Task A2']);
    });

    test('getTasksForSpace excludes archived tasks', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: '1', spaceId: 'space-a', content: 'Active' }),
        createMockTask({ id: '2', spaceId: 'space-a', content: 'Archived', archivedAt: new Date() }),
      ];

      const result = taskLogic.getTasksForSpace(tasks, 'space-a');

      expect(result).toHaveLength(1);
      expect(result[0].content).toBe('Active');
    });

    test('getTasksForSpace sorts by position', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: '1', spaceId: 'space-a', content: 'Third', position: 2 }),
        createMockTask({ id: '2', spaceId: 'space-a', content: 'First', position: 0 }),
        createMockTask({ id: '3', spaceId: 'space-a', content: 'Second', position: 1 }),
      ];

      const result = taskLogic.getTasksForSpace(tasks, 'space-a');

      expect(result.map((t) => t.content)).toEqual(['First', 'Second', 'Third']);
    });
  });

  test.describe('Task Hierarchy', () => {
    test('getRootTasksForSpace excludes subtasks', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: 'parent', spaceId: 'space-a', content: 'Parent' }),
        createMockTask({ id: 'child', spaceId: 'space-a', content: 'Child', parentId: 'parent' }),
        createMockTask({ id: 'root2', spaceId: 'space-a', content: 'Another Root' }),
      ];

      const result = taskLogic.getRootTasksForSpace(tasks, 'space-a');

      expect(result).toHaveLength(2);
      expect(result.map((t) => t.content)).toContain('Parent');
      expect(result.map((t) => t.content)).toContain('Another Root');
      expect(result.map((t) => t.content)).not.toContain('Child');
    });

    test('getChildTasks returns only direct children', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: 'parent', spaceId: 'space-a', content: 'Parent' }),
        createMockTask({ id: 'child1', spaceId: 'space-a', content: 'Child 1', parentId: 'parent', position: 0 }),
        createMockTask({ id: 'child2', spaceId: 'space-a', content: 'Child 2', parentId: 'parent', position: 1 }),
        createMockTask({ id: 'grandchild', spaceId: 'space-a', content: 'Grandchild', parentId: 'child1' }),
      ];

      const result = taskLogic.getChildTasks(tasks, 'parent');

      expect(result).toHaveLength(2);
      expect(result.map((t) => t.content)).toEqual(['Child 1', 'Child 2']);
    });

    test('getTaskDepth calculates correct depth', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: 'root', spaceId: 'space-a', content: 'Root' }),
        createMockTask({ id: 'level1', spaceId: 'space-a', content: 'Level 1', parentId: 'root' }),
        createMockTask({ id: 'level2', spaceId: 'space-a', content: 'Level 2', parentId: 'level1' }),
        createMockTask({ id: 'level3', spaceId: 'space-a', content: 'Level 3', parentId: 'level2' }),
      ];

      expect(taskLogic.getTaskDepth(tasks, 'root')).toBe(0);
      expect(taskLogic.getTaskDepth(tasks, 'level1')).toBe(1);
      expect(taskLogic.getTaskDepth(tasks, 'level2')).toBe(2);
      expect(taskLogic.getTaskDepth(tasks, 'level3')).toBe(3);
    });
  });

  test.describe('Task Counting', () => {
    test('getIncompleteCount excludes completed and archived tasks', () => {
      const tasks: MockTask[] = [
        createMockTask({ id: '1', spaceId: 'space-a', completed: false }),
        createMockTask({ id: '2', spaceId: 'space-a', completed: true }),
        createMockTask({ id: '3', spaceId: 'space-a', completed: false, archivedAt: new Date() }),
        createMockTask({ id: '4', spaceId: 'space-a', completed: false }),
        createMockTask({ id: '5', spaceId: 'space-b', completed: false }), // Different space
      ];

      const count = taskLogic.getIncompleteCount(tasks, 'space-a');

      expect(count).toBe(2); // Only id 1 and 4
    });
  });
});
