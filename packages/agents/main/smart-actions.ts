// Smart action parser - analyzes agent messages and generates context-aware actions

export interface SmartAction {
  id: string;
  label: string;
  value: string;
  type: 'approve' | 'deny' | 'choice' | 'custom';
  recommended?: boolean;
  dangerous?: boolean;
  description?: string;
}

/**
 * Parse an assistant message and generate smart actions based on what the agent is asking
 */
export function parseSmartActions(message: string): SmartAction[] {
  const actions: SmartAction[] = [];
  const lowerMessage = message.toLowerCase();

  // ============================================
  // Pattern: Binary yes/no questions
  // ============================================

  // Pattern: "(y/n)" or "(yes/no)"
  if (/\(y\/n\)|\(yes\/no\)/i.test(message)) {
    actions.push(
      { id: 'yes', label: 'Yes', value: 'y\n', type: 'approve', recommended: true },
      { id: 'no', label: 'No', value: 'n\n', type: 'deny' }
    );
  }

  // Pattern: "Proceed?" or "Continue?"
  else if (/proceed\?|continue\?|should i/i.test(message)) {
    actions.push(
      { id: 'yes', label: 'Yes, proceed', value: 'y\n', type: 'approve', recommended: true },
      { id: 'no', label: 'No, stop', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Pattern: Numbered choices
  // ============================================

  // Pattern: "1) Option A  2) Option B" or "1. Option A  2. Option B"
  const numberedChoices = message.match(/(?:^|\n)\s*(\d+)[.)]\s*([^\n]+)/gm);
  if (numberedChoices && numberedChoices.length >= 2) {
    for (const choice of numberedChoices.slice(0, 6)) {
      // Max 6 choices
      const match = choice.match(/(\d+)[.)]\s*(.+)/);
      if (match) {
        const [, num, text] = match;
        const cleanText = text.trim().slice(0, 40);
        actions.push({
          id: `choice-${num}`,
          label: `${num}. ${cleanText}${text.length > 40 ? '...' : ''}`,
          value: `${num}\n`,
          type: 'choice',
        });
      }
    }
  }

  // ============================================
  // Pattern: Command execution confirmation
  // ============================================

  // Pattern: "Run `command`?" or "Execute: `command`"
  const cmdMatch = message.match(
    /(?:run|execute|running|shall i run)[:\s]*`([^`]+)`\??/i
  );
  if (cmdMatch && actions.length === 0) {
    const cmd = cmdMatch[1];
    const isDangerous =
      /rm\s+-rf|sudo|DROP\s+|DELETE\s+FROM|--force|--hard|\|\s*rm/.test(cmd);

    actions.push(
      {
        id: 'run',
        label: isDangerous ? `⚠️ Run: ${cmd.slice(0, 30)}...` : `Run: ${cmd.slice(0, 35)}`,
        value: 'y\n',
        type: 'approve',
        recommended: !isDangerous,
        dangerous: isDangerous,
      },
      { id: 'skip', label: 'Skip', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Pattern: File edit confirmation
  // ============================================

  // Pattern: "Edit file.ts?" or "Modify src/component.tsx?"
  const fileMatch = message.match(
    /(?:edit|modify|update|change|write to)[:\s]*[`"]?([^\s`"?]+\.[a-z]+)[`"]?\??/i
  );
  if (fileMatch && actions.length === 0) {
    const file = fileMatch[1];
    actions.push(
      {
        id: 'approve-edit',
        label: `Edit ${file.split('/').pop() || file}`,
        value: 'y\n',
        type: 'approve',
        recommended: true,
      },
      { id: 'deny-edit', label: 'Deny', value: 'n\n', type: 'deny' },
      { id: 'show-diff', label: 'Show diff first', value: 'diff\n', type: 'custom' }
    );
  }

  // ============================================
  // Pattern: Multiple file changes
  // ============================================

  // Pattern: "I'll modify X files" or "Changes to N files"
  const multiFileMatch = message.match(/(\d+)\s*files?/i);
  if (multiFileMatch && lowerMessage.includes('modif') && actions.length === 0) {
    const count = parseInt(multiFileMatch[1]);
    actions.push(
      {
        id: 'approve-all',
        label: `Approve all ${count} changes`,
        value: 'y\n',
        type: 'approve',
        recommended: count <= 5,
        dangerous: count > 10,
      },
      { id: 'one-by-one', label: 'Review one by one', value: 'one by one\n', type: 'custom' },
      { id: 'deny-all', label: 'Deny all', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Pattern: Install/dependency confirmation
  // ============================================

  // Pattern: "Install package?" or "Add dependency?"
  if (
    /install|add.*dependency|npm\s+i|yarn\s+add|pnpm\s+add/i.test(message) &&
    actions.length === 0
  ) {
    const pkgMatch = message.match(
      /(?:install|add)[:\s]+([a-z@][a-z0-9@/_-]+)/i
    );
    const pkg = pkgMatch ? pkgMatch[1] : 'package';

    actions.push(
      {
        id: 'install',
        label: `Install ${pkg.slice(0, 30)}`,
        value: 'y\n',
        type: 'approve',
        recommended: true,
      },
      { id: 'skip-install', label: 'Skip', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Pattern: Delete confirmation
  // ============================================

  // Pattern: "Delete file?" or "Remove directory?"
  if (/delete|remove/i.test(lowerMessage) && /\?/.test(message) && actions.length === 0) {
    actions.push(
      {
        id: 'delete',
        label: 'Delete',
        value: 'y\n',
        type: 'approve',
        dangerous: true,
      },
      { id: 'keep', label: 'Keep', value: 'n\n', type: 'deny', recommended: true }
    );
  }

  // ============================================
  // Pattern: Git operations
  // ============================================

  // Pattern: "Commit changes?" or "Push to remote?"
  if (/commit|push|merge|rebase|checkout/i.test(lowerMessage) && actions.length === 0) {
    const gitOp = lowerMessage.includes('commit')
      ? 'Commit'
      : lowerMessage.includes('push')
        ? 'Push'
        : lowerMessage.includes('merge')
          ? 'Merge'
          : 'Proceed';

    actions.push(
      { id: 'git-yes', label: gitOp, value: 'y\n', type: 'approve' },
      { id: 'git-no', label: 'Cancel', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Pattern: Test running
  // ============================================

  if (/run.*tests?|test.*suite/i.test(lowerMessage) && actions.length === 0) {
    actions.push(
      { id: 'run-tests', label: 'Run tests', value: 'y\n', type: 'approve', recommended: true },
      { id: 'skip-tests', label: 'Skip', value: 'n\n', type: 'deny' }
    );
  }

  // ============================================
  // Default actions if no patterns matched
  // ============================================

  if (actions.length === 0) {
    // Check if it looks like a question
    if (/\?/.test(message)) {
      actions.push(
        { id: 'yes', label: 'Yes', value: 'y\n', type: 'approve' },
        { id: 'no', label: 'No', value: 'n\n', type: 'deny' },
        { id: 'continue', label: 'Continue', value: '\n', type: 'approve' }
      );
    } else {
      // Not a question, just provide continue/abort
      actions.push(
        { id: 'continue', label: 'Continue', value: '\n', type: 'approve' }
      );
    }
  }

  // ============================================
  // Always add abort option at the end
  // ============================================

  actions.push({
    id: 'abort',
    label: 'Abort',
    value: '\x03',
    type: 'deny',
    dangerous: true,
  });

  return actions;
}

