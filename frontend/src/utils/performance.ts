import { useEffect, useState, useRef, useCallback } from 'react';

export function useDebounce<T>(value: T, delay: number): T {
  const [debouncedValue, setDebouncedValue] = useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => {
      clearTimeout(handler);
    };
  }, [value, delay]);

  return debouncedValue;
}

export function useThrottle<T>(value: T, interval: number): T {
  const [throttledValue, setThrottledValue] = useState<T>(value);
  const lastUpdate = useRef<number>(Date.now());

  useEffect(() => {
    const now = Date.now();
    if (now - lastUpdate.current >= interval) {
      lastUpdate.current = now;
      setThrottledValue(value);
    }
  }, [value, interval]);

  return throttledValue;
}

export function useBatchRender<T>(
  data: T[],
  batchSize: number = 10,
  interval: number = 50
): T[] {
  const [renderedData, setRenderedData] = useState<T[]>([]);
  const currentIndex = useRef(0);

  useEffect(() => {
    currentIndex.current = 0;
    setRenderedData([]);

    const timer = setInterval(() => {
      if (currentIndex.current >= data.length) {
        clearInterval(timer);
        return;
      }

      const nextBatch = data.slice(currentIndex.current, currentIndex.current + batchSize);
      setRenderedData(prev => [...prev, ...nextBatch]);
      currentIndex.current += batchSize;
    }, interval);

    return () => clearInterval(timer);
  }, [data, batchSize, interval]);

  return renderedData;
}

export function useStreamingText(text: string, charsPerFrame: number = 3): string {
  const [displayedText, setDisplayedText] = useState('');
  const animationRef = useRef<number>();
  const currentIndex = useRef(0);

  useEffect(() => {
    currentIndex.current = 0;
    setDisplayedText('');

    const animate = () => {
      if (currentIndex.current >= text.length) {
        return;
      }

      const nextIndex = Math.min(currentIndex.current + charsPerFrame, text.length);
      setDisplayedText(text.slice(0, nextIndex));
      currentIndex.current = nextIndex;

      if (nextIndex < text.length) {
        animationRef.current = requestAnimationFrame(animate);
      }
    };

    animationRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationRef.current) {
        cancelAnimationFrame(animationRef.current);
      }
    };
  }, [text, charsPerFrame]);

  return displayedText;
}

export function useVirtualList<T>(
  items: T[],
  itemHeight: number,
  containerHeight: number
) {
  const [scrollTop, setScrollTop] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const totalHeight = items.length * itemHeight;
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight));
  const visibleItemCount = Math.ceil(containerHeight / itemHeight) + 2;
  const endIndex = Math.min(items.length, startIndex + visibleItemCount);
  const visibleItems = items.slice(startIndex, endIndex);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  return {
    containerRef,
    totalHeight,
    visibleItems,
    startIndex,
    handleScroll,
    offsetY: startIndex * itemHeight
  };
}

export function useIntersectionObserver(
  options: IntersectionObserverInit = {}
) {
  const [isIntersecting, setIsIntersecting] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => {
      setIsIntersecting(entry.isIntersecting);
    }, options);

    if (ref.current) {
      observer.observe(ref.current);
    }

    return () => {
      observer.disconnect();
    };
  }, [options]);

  return { ref, isIntersecting };
}

export function useRequestAnimationFrame(callback: () => void) {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  }, [callback]);

  useEffect(() => {
    let animationId: number;

    const animate = () => {
      callbackRef.current();
      animationId = requestAnimationFrame(animate);
    };

    animationId = requestAnimationFrame(animate);

    return () => cancelAnimationFrame(animationId);
  }, []);
}

export function measurePerformance(label: string) {
  const startTime = performance.now();
  
  return () => {
    const endTime = performance.now();
    const duration = endTime - startTime;
    console.log(`[Performance] ${label}: ${duration.toFixed(2)}ms`);
    return duration;
  };
}

export function withPerformanceLogging<T extends (...args: any[]) => any>(
  fn: T,
  label: string
): (...args: Parameters<T>) => ReturnType<T> {
  return (...args) => {
    const start = performance.now();
    const result = fn(...args);
    const end = performance.now();
    console.log(`[Performance] ${label}: ${(end - start).toFixed(2)}ms`);
    return result;
  };
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(query);
    setMatches(media.matches);

    const listener = (e: MediaQueryListEvent) => setMatches(e.matches);
    media.addEventListener('change', listener);

    return () => media.removeEventListener('change', listener);
  }, [query]);

  return matches;
}

export function useDebouncedCallback<T extends (...args: any[]) => any>(
  callback: T,
  delay: number
): (...args: Parameters<T>) => void {
  const timeoutRef = useRef<NodeJS.Timeout>();

  return useCallback(
    (...args: Parameters<T>) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = setTimeout(() => callback(...args), delay);
    },
    [callback, delay]
  );
}
