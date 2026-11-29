/**
 * Filesystem and History storage for DownSindrome
 */

const HISTORY_KEY = 'downsindrome_history';

export class FilesystemManager {
  static getHistory() {
    try {
      const stored = localStorage.getItem(HISTORY_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch (e) {
      return [];
    }
  }

  static addHistoryItem(item) {
    try {
      const list = this.getHistory();
      const updated = [
        {
          id: Date.now().toString(),
          timestamp: new Date().toISOString(),
          ...item
        },
        ...list.slice(0, 49) // Keep last 50 items
      ];
      localStorage.setItem(HISTORY_KEY, JSON.stringify(updated));
      return updated;
    } catch (e) {
      console.warn('Could not save history:', e);
      return [];
    }
  }

  static clearHistory() {
    try {
      localStorage.removeItem(HISTORY_KEY);
    } catch (e) {}
  }
}
