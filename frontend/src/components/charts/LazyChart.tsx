import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Skeleton } from 'lucide-react';

interface LazyChartProps {
  chartComponent: React.ReactNode;
  chartId: string;
  placeholder?: React.ReactNode;
  preload?: boolean;
  delay?: number;
  onLoad?: () => void;
}

const LazyChart: React.FC<LazyChartProps> = ({
  chartComponent,
  chartId,
  placeholder,
  preload = false,
  delay = 200,
  onLoad,
}) => {
  const [isVisible, setIsVisible] = useState(preload);
  const [isLoaded, setIsLoaded] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const loadTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (preload || isLoaded) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting && !isVisible) {
            setIsVisible(true);

            if (loadTimerRef.current) {
              clearTimeout(loadTimerRef.current);
            }

            loadTimerRef.current = window.setTimeout(() => {
              setIsLoaded(true);
              if (onLoad) onLoad();
            }, delay);
          }
        });
      },
      {
        rootMargin: '200px',
        threshold: 0.1,
      }
    );

    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    return () => {
      if (containerRef.current) {
        observer.unobserve(containerRef.current);
      }
      if (loadTimerRef.current) {
        clearTimeout(loadTimerRef.current);
      }
    };
  }, [preload, delay, onLoad, isVisible, isLoaded]);

  const defaultPlaceholder = (
    <div className="h-full w-full bg-gray-50 rounded-lg flex flex-col items-center justify-center gap-2">
      <div className="animate-pulse flex flex-col items-center">
        <Skeleton className="w-8 h-8 text-gray-300" />
        <div className="text-sm text-gray-400 mt-2">加载中...</div>
      </div>
    </div>
  );

  return (
    <div ref={containerRef} data-chart-id={chartId} className="h-full w-full">
      {isLoaded ? chartComponent : (placeholder || defaultPlaceholder)}
    </div>
  );
};

interface LazyChartGridProps {
  charts: Array<{
    id: string;
    component: React.ReactNode;
    priority?: 'high' | 'normal' | 'low';
    placeholder?: React.ReactNode;
  }>;
  className?: string;
  maxConcurrent?: number;
}

const LazyChartGrid: React.FC<LazyChartGridProps> = ({
  charts,
  className = '',
  maxConcurrent = 4,
}) => {
  const [loadedCharts, setLoadedCharts] = useState<Set<string>>(new Set());
  const [currentIndex, setCurrentIndex] = useState(0);

  useEffect(() => {
    if (charts.length === 0) return;

    const sortedCharts = [...charts].sort((a, b) => {
      const priorityOrder = { high: 0, normal: 1, low: 2 };
      return (priorityOrder[a.priority || 'normal'] || 1) - (priorityOrder[b.priority || 'normal'] || 1);
    });

    let idx = 0;
    const loadNext = () => {
      if (idx >= sortedCharts.length) return;

      const batch = sortedCharts.slice(idx, idx + maxConcurrent);
      const batchIds = batch.map((c) => c.id);

      setLoadedCharts((prev) => {
        const next = new Set(prev);
        batchIds.forEach((id) => next.add(id));
        return next;
      });

      idx += maxConcurrent;
      setCurrentIndex(idx);

      if (idx < sortedCharts.length) {
        setTimeout(loadNext, 200);
      }
    };

    loadNext();
  }, [charts, maxConcurrent]);

  return (
    <div className={className}>
      {charts.map((chart) => (
        <div key={chart.id} className="h-full">
          {loadedCharts.has(chart.id) ? (
            chart.component
          ) : (
            chart.placeholder || (
              <div className="h-full bg-gray-50 rounded-lg animate-pulse" />
            )
          )}
        </div>
      ))}
    </div>
  );
};

export { LazyChart, LazyChartGrid };
export default LazyChart;
