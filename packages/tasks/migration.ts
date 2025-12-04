/**
 * Tasks Migration
 *
 * Migrates data from old task systems to unified store:
 * - Workspace tasks (maestro-workspace-tasks)
 * - Kanban tasks (maestro-tasks)
 *
 * Run once on module load if migration version is 0.
 */

import { getTasksStore } from './store';
import type { Task, TaskStatus, TaskPriority } from './types';

const CURRENT_MIGRATION_VERSION = 1;

// Old type definitions for migration
interface OldWorkspaceTask {
  id: string;
  spaceId: string;
  content: string;
  completed: boolean;
  completedAt?: Date;
  archivedAt?: Date;
  createdAt: Date;
  position: number;
  isFavourited?: boolean;
  favouritedAt?: Date;
  parentId?: string;
}

interface OldKanbanTask {
  id: string;
  boardTabId: string;
  title: string;
  description?: string;
  status: 'inbox' | 'next' | 'active' | 'done' | 'archived';
  priority: 0 | 1 | 2 | 3;
  createdAt: Date;
  startedAt?: Date;
  completedAt?: Date;
  archivedAt?: Date;
  timeSpent: number;
  sessions: unknown[];
  linkedTabIds: string[];
  linkedAppIds: string[];
  linkedNoteIds: string[];
  labels: string[];
  dueDate?: Date;
  parentId?: string;
}

interface OldTab {
  id: string;
  spaceId: string;
  type: string;
  title: string;
}

/**
 * Read data from IndexedDB directly
 */
async function readFromIndexedDB<T>(storeName: string): Promise<T | null> {
  return new Promise((resolve) => {
    const request = indexedDB.open('maestro-idb');

    request.onerror = () => {
      console.warn(`[TasksMigration] Failed to open IndexedDB`);
      resolve(null);
    };

    request.onsuccess = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(storeName)) {
        console.debug(`[TasksMigration] Store ${storeName} not found`);
        db.close();
        resolve(null);
        return;
      }

      const transaction = db.transaction(storeName, 'readonly');
      const store = transaction.objectStore(storeName);
      const getRequest = store.get(storeName);

      getRequest.onsuccess = () => {
        db.close();
        resolve(getRequest.result as T | null);
      };

      getRequest.onerror = () => {
        console.warn(`[TasksMigration] Failed to read ${storeName}`);
        db.close();
        resolve(null);
      };
    };
  });
}

/**
 * Map old kanban status to new unified status
 */
function mapKanbanStatus(oldStatus: OldKanbanTask['status']): TaskStatus {
  switch (oldStatus) {
    case 'inbox':
      return 'inbox';
    case 'next':
      return 'todo';
    case 'active':
      return 'in-progress';
    case 'done':
      return 'done';
    case 'archived':
      return 'archived';
    default:
      return 'inbox';
  }
}

/**
 * Map old kanban priority to new unified priority
 */
function mapKanbanPriority(oldPriority: OldKanbanTask['priority']): TaskPriority {
  switch (oldPriority) {
    case 0:
      return 'none';
    case 1:
      return 'low';
    case 2:
      return 'medium';
    case 3:
      return 'high';
    default:
      return 'none';
  }
}

/**
 * Migrate workspace tasks to unified format
 */
function migrateWorkspaceTasks(oldTasks: OldWorkspaceTask[]): Task[] {
  return oldTasks
    .filter((t) => !t.parentId) // Skip subtasks for now (spec says flat v1)
    .map((old): Task => {
      // Determine status
      let status: TaskStatus = 'inbox';
      if (old.archivedAt) {
        status = 'archived';
      } else if (old.completed) {
        status = 'done';
      }

      // Favourited → high priority
      const priority: TaskPriority = old.isFavourited ? 'high' : 'none';

      return {
        id: old.id,
        spaceId: old.spaceId,
        title: old.content,
        description: undefined,
        status,
        priority,
        labels: [],
        position: old.position,
        createdAt: new Date(old.createdAt),
        updatedAt: undefined,
        completedAt: old.completedAt ? new Date(old.completedAt) : undefined,
        archivedAt: old.archivedAt ? new Date(old.archivedAt) : undefined,
      };
    });
}

/**
 * Migrate kanban tasks to unified format
 */
function migrateKanbanTasks(
  oldTasks: OldKanbanTask[],
  tabToSpace: Map<string, string>
): Task[] {
  return oldTasks
    .map((old): Task | null => {
      // Find the spaceId for this boardTabId
      const spaceId = tabToSpace.get(old.boardTabId);
      if (!spaceId) {
        console.warn(
          `[TasksMigration] Cannot migrate kanban task ${old.id}: no spaceId for tab ${old.boardTabId}`
        );
        return null;
      }

      return {
        id: old.id,
        spaceId,
        title: old.title,
        description: old.description,
        status: mapKanbanStatus(old.status),
        priority: mapKanbanPriority(old.priority),
        labels: old.labels || [],
        position: 0, // Will be recalculated
        createdAt: new Date(old.createdAt),
        updatedAt: undefined,
        completedAt: old.completedAt ? new Date(old.completedAt) : undefined,
        archivedAt: old.archivedAt ? new Date(old.archivedAt) : undefined,
      };
    })
    .filter((t): t is Task => t !== null);
}

/**
 * Recalculate positions for all tasks
 * Groups by spaceId + status and assigns sequential positions
 */
function recalculatePositions(tasks: Task[]): void {
  // Group by spaceId + status
  const groups = new Map<string, Task[]>();

  tasks.forEach((task) => {
    const key = `${task.spaceId}:${task.status}`;
    const existing = groups.get(key);
    if (existing) {
      existing.push(task);
    } else {
      groups.set(key, [task]);
    }
  });

  // Sort each group by original position/createdAt and reassign
  groups.forEach((groupTasks) => {
    groupTasks.sort((a, b) => {
      // First by position, then by createdAt
      if (a.position !== b.position) return a.position - b.position;
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });
    groupTasks.forEach((task, index) => {
      task.position = index;
    });
  });
}

/**
 * Run the migration
 */
export async function runTasksMigration(): Promise<void> {
  const store = getTasksStore();

  // Check if already migrated
  if (store._migrationVersion >= CURRENT_MIGRATION_VERSION) {
    console.debug('[TasksMigration] Already at version', store._migrationVersion);
    return;
  }

  // eslint-disable-next-line no-console -- Migration logging is intentional
  console.log('[TasksMigration] Starting migration to version', CURRENT_MIGRATION_VERSION);

  // Read old data from IndexedDB
  const [workspaceTasksData, kanbanTasksData, workspaceData] = await Promise.all([
    readFromIndexedDB<{ tasks: OldWorkspaceTask[] }>('maestro-workspace-tasks'),
    readFromIndexedDB<{ tasks: OldKanbanTask[] }>('maestro-tasks'),
    readFromIndexedDB<{ tabs: Record<string, OldTab> }>('maestro-workspace'),
  ]);

  // Build tab → spaceId mapping
  const tabToSpace = new Map<string, string>();
  if (workspaceData?.tabs) {
    Object.values(workspaceData.tabs).forEach((tab) => {
      tabToSpace.set(tab.id, tab.spaceId);
    });
  }

  // Migrate workspace tasks
  const migratedWorkspace: Task[] = [];
  if (workspaceTasksData?.tasks && workspaceTasksData.tasks.length > 0) {
    const migrated = migrateWorkspaceTasks(workspaceTasksData.tasks);
    migratedWorkspace.push(...migrated);
    // eslint-disable-next-line no-console -- Migration logging is intentional
    console.log(`[TasksMigration] Migrated ${migrated.length} workspace tasks`);
  }

  // Migrate kanban tasks
  const migratedKanban: Task[] = [];
  if (kanbanTasksData?.tasks && kanbanTasksData.tasks.length > 0) {
    const migrated = migrateKanbanTasks(kanbanTasksData.tasks, tabToSpace);
    migratedKanban.push(...migrated);
    // eslint-disable-next-line no-console -- Migration logging is intentional
    console.log(`[TasksMigration] Migrated ${migrated.length} kanban tasks`);
  }

  // Combine, dedupe by ID (workspace takes precedence if conflict), and recalculate positions
  const allTasks = [...migratedWorkspace];
  const existingIds = new Set(allTasks.map((t) => t.id));

  migratedKanban.forEach((task) => {
    if (!existingIds.has(task.id)) {
      allTasks.push(task);
    }
  });

  recalculatePositions(allTasks);

  // Write to store
  store.tasks = allTasks;
  store._migrationVersion = CURRENT_MIGRATION_VERSION;

  // eslint-disable-next-line no-console -- Migration logging is intentional
  console.log(
    `[TasksMigration] Complete. Total tasks: ${allTasks.length} (${migratedWorkspace.length} from workspace, ${migratedKanban.length} from kanban)`
  );
}
