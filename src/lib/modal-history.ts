interface ModalHistoryEntry {
  id: string;
  token: string;
  onClose: () => void;
  pushed: boolean;
  closedByPopState: boolean;
  pendingCleanupTimer: ReturnType<typeof setTimeout> | null;
}

const modalStack: ModalHistoryEntry[] = [];
let popstateBound = false;
let programmaticBackCount = 0;

function ensurePopstateListener() {
  if (typeof window === 'undefined' || popstateBound) return;
  popstateBound = true;

  window.addEventListener('popstate', () => {
    if (programmaticBackCount > 0) {
      programmaticBackCount -= 1;
      return;
    }

    const top = modalStack.pop();
    if (top) {
      top.closedByPopState = true;
      top.onClose();
    }
  });
}

/**
 * Registers a modal/overlay layer on the shared browser history stack so:
 * - React StrictMode remounts do not emit spurious history.back()/popstate events.
 * - Closing a nested modal only removes that layer and leaves sheets below it open.
 * - System Back closes only the topmost active layer at a time.
 */
export function registerModalHistory(id: string, onClose: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  ensurePopstateListener();

  // Reuse an entry whose cleanup was just scheduled in the same tick (StrictMode double-mount)
  let entry: ModalHistoryEntry | undefined;
  for (let i = modalStack.length - 1; i >= 0; i -= 1) {
    if (modalStack[i].id === id && modalStack[i].pendingCleanupTimer !== null) {
      entry = modalStack[i];
      break;
    }
  }

  if (entry) {
    clearTimeout(entry.pendingCleanupTimer!);
    entry.pendingCleanupTimer = null;
    entry.closedByPopState = false;
    entry.onClose = onClose;
  } else {
    const token = `modal_${id}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    entry = {
      id,
      token,
      onClose,
      pushed: false,
      closedByPopState: false,
      pendingCleanupTimer: null,
    };
    modalStack.push(entry);

    try {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState({ ...currentState, modalId: id, modalToken: token }, '');
      entry.pushed = true;
    } catch {
      // Ignore environments where pushState is blocked
    }
  }

  const activeEntry = entry;
  return () => {
    if (activeEntry.closedByPopState) return;

    activeEntry.pendingCleanupTimer = setTimeout(() => {
      activeEntry.pendingCleanupTimer = null;
      const idx = modalStack.indexOf(activeEntry);
      if (idx === -1) return;
      modalStack.splice(idx, 1);

      if (!activeEntry.closedByPopState && activeEntry.pushed) {
        try {
          if (window.history.state?.modalToken === activeEntry.token) {
            programmaticBackCount += 1;
            window.history.back();
          }
        } catch {
          programmaticBackCount = Math.max(0, programmaticBackCount - 1);
        }
      }
    }, 0);
  };
}
