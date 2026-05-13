import { Card } from '../types';

interface FilterOptions {
  search?: string;
  assigneeIds?: string[];
  tagIds?: string[];
  priorities?: string[];
  dueDateStart?: string;
  dueDateEnd?: string;
}

interface WorkerResult {
  filteredCards: Card[];
  timing: number;
  cardCount: number;
  filteredCount: number;
}

class FilterWorkerManager {
  private worker: Worker | null = null;
  private pendingRequests: Map<number, (result: WorkerResult) => void> = new Map();
  private requestId = 0;
  private initPromise: Promise<void> | null = null;

  private init() {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve) => {
      try {
        this.worker = new Worker(
          new URL('../workers/filterWorker.worker.ts', import.meta.url),
          { type: 'module' }
        );

        this.worker.onmessage = (event: MessageEvent) => {
          const { requestId, result } = event.data;
          const callback = this.pendingRequests.get(requestId);
          if (callback) {
            callback(result);
            this.pendingRequests.delete(requestId);
          }
        };

        this.worker.onerror = (error) => {
          console.error('[FilterWorker] Worker error:', error);
        };

        resolve();
      } catch (error) {
        console.warn('[FilterWorker] Failed to create worker, falling back to main thread:', error);
        this.worker = null;
        resolve();
      }
    });

    return this.initPromise;
  }

  async filter(cards: Card[], filters: FilterOptions): Promise<WorkerResult> {
    await this.init();

    if (!this.worker) {
      const startTime = performance.now();
      const result = this.filterSync(cards, filters);
      return {
        filteredCards: result,
        timing: performance.now() - startTime,
        cardCount: cards.length,
        filteredCount: result.length,
      };
    }

    return new Promise((resolve) => {
      const id = this.requestId++;
      this.pendingRequests.set(id, resolve);

      this.worker!.postMessage({
        type: 'filter',
        requestId: id,
        payload: { cards, filters },
      });
    });
  }

  private filterSync(cards: Card[], filters: FilterOptions): Card[] {
    let filtered = cards;

    if (filters.search && filters.search.trim()) {
      const searchLower = filters.search.toLowerCase();
      filtered = filtered.filter((card) =>
        card.title.toLowerCase().includes(searchLower) ||
        (card.description && card.description.toLowerCase().includes(searchLower))
      );
    }

    if (filters.assigneeIds && filters.assigneeIds.length > 0) {
      filtered = filtered.filter((card) =>
        filters.assigneeIds!.includes(card.assigneeId || '')
      );
    }

    if (filters.tagIds && filters.tagIds.length > 0) {
      filtered = filtered.filter((card) =>
        card.tags && card.tags.some((tag) => filters.tagIds!.includes(tag.id))
      );
    }

    if (filters.priorities && filters.priorities.length > 0) {
      filtered = filtered.filter((card) =>
        filters.priorities!.includes(card.priority)
      );
    }

    if (filters.dueDateStart) {
      const startDate = new Date(filters.dueDateStart);
      filtered = filtered.filter((card) =>
        card.dueDate && new Date(card.dueDate) >= startDate
      );
    }

    if (filters.dueDateEnd) {
      const endDate = new Date(filters.dueDateEnd);
      filtered = filtered.filter((card) =>
        card.dueDate && new Date(card.dueDate) <= endDate
      );
    }

    return filtered;
  }

  terminate() {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
      this.pendingRequests.clear();
      this.initPromise = null;
    }
  }
}

export const filterWorkerManager = new FilterWorkerManager();
