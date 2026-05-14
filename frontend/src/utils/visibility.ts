type VisibilityState = 'visible' | 'hidden' | 'prerender' | 'unloaded';

interface VisibilityOptions {
  onVisible?: () => void;
  onHidden?: () => void;
  onChange?: (isVisible: boolean) => void;
  debounceMs?: number;
}

let visibilityListeners = new Map<number, VisibilityOptions>();
let listenerIdCounter = 0;
let isVisible = true;

function getVisibility(): boolean {
  if (typeof document === 'undefined') return true;
  return document.visibilityState === 'visible';
}

function handleVisibilityChange() {
  const currentVisibility = getVisibility();

  if (currentVisibility !== isVisible) {
    isVisible = currentVisibility;

    for (const [, options] of visibilityListeners) {
      if (currentVisibility) {
        if (options.onVisible) options.onVisible();
      } else {
        if (options.onHidden) options.onHidden();
      }

      if (options.onChange) {
        options.onChange(currentVisibility);
      }
    }
  }
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', handleVisibilityChange, false);
}

export function useVisibility(options: VisibilityOptions): { isVisible: boolean } {
  const listenerId = listenerIdCounter++;
  visibilityListeners.set(listenerId, options);

  return { isVisible: getVisibility() };
}

export function removeVisibilityListener(listenerId: number) {
  visibilityListeners.delete(listenerId);
}

export function isPageVisible(): boolean {
  return getVisibility();
}

export function getAdaptiveInterval(baseInterval: number): number {
  const visible = getVisibility();

  if (!visible) {
    return baseInterval * 2;
  }

  return baseInterval;
}

export interface ThrottledPusher {
  push: (data: any) => void;
  flush: () => void;
  destroy: () => void;
}

export function createBatchPusher(
  flushCallback: (batch: any[]) => void,
  options: {
    maxBatchSize?: number;
    maxDelayMs?: number;
    useRaf?: boolean;
  } = {}
): ThrottledPusher {
  const {
    maxBatchSize = 100,
    maxDelayMs = 16,
    useRaf = true,
  } = options;

  let queue: any[] = [];
  let rafId: number | null = null;
  let timeoutId: number | null = null;

  const scheduleFlush = () => {
    if (useRaf && typeof requestAnimationFrame !== 'undefined') {
      if (rafId === null) {
        rafId = requestAnimationFrame(flush);
      }
    } else {
      if (timeoutId === null) {
        timeoutId = window.setTimeout(flush, maxDelayMs);
      }
    }
  };

  const flush = () => {
    if (queue.length > 0) {
      flushCallback([...queue]);
      queue = [];
    }
    rafId = null;
    timeoutId = null;
  };

  const push = (data: any) => {
    queue.push(data);

    if (queue.length >= maxBatchSize) {
      flush();
    } else {
      scheduleFlush();
    }
  };

  const destroy = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
    }
    if (timeoutId !== null) {
      clearTimeout(timeoutId);
    }
    queue = [];
  };

  return { push, flush, destroy };
}

export default {
  useVisibility,
  isPageVisible,
  getAdaptiveInterval,
  createBatchPusher,
};
