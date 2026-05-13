import { Card } from '../types';

interface FilterOptions {
  search?: string;
  assigneeIds?: string[];
  tagIds?: string[];
  priorities?: string[];
  dueDateStart?: string;
  dueDateEnd?: string;
}

interface WorkerMessage {
  type: 'filter';
  payload: {
    cards: Card[];
    filters: FilterOptions;
  };
}

interface WorkerResponse {
  type: 'filter_result';
  payload: {
    filteredCards: Card[];
    timing: number;
    cardCount: number;
    filteredCount: number;
  };
}

const filterCards = (cards: Card[], filters: FilterOptions): Card[] => {
  const startTime = performance.now();
  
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

  const endTime = performance.now();
  console.log(`[FilterWorker] Filtered ${cards.length} cards in ${endTime - startTime}ms, result: ${filtered.length}`);

  return filtered;
};

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const { type, payload } = event.data;

  if (type === 'filter') {
    const startTime = performance.now();
    const filteredCards = filterCards(payload.cards, payload.filters);
    const endTime = performance.now();

    const response: WorkerResponse = {
      type: 'filter_result',
      payload: {
        filteredCards,
        timing: endTime - startTime,
        cardCount: payload.cards.length,
        filteredCount: filteredCards.length,
      },
    };

    self.postMessage(response);
  }
};
