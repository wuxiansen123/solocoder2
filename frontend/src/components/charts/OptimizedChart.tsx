import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import ReactECharts from 'echarts-for-react';
import * as echarts from 'echarts';
import { smartDownsample, getRendererForDataSize, DataPoint } from '../utils/lttb';
import { isPageVisible } from '../utils/visibility';

interface OptimizedChartProps {
  chartType: 'line' | 'area' | 'bar' | 'pie' | 'table' | 'metric' | 'trend';
  data: any[];
  xField?: string;
  yField?: string;
  seriesField?: string;
  title?: string;
  showLegend?: boolean;
  maxDataPoints?: number;
  targetDataPoints?: number;
  autoDownsample?: boolean;
  autoRenderer?: boolean;
  onDataClick?: (params: any) => void;
  height?: number;
  theme?: 'light' | 'dark';
  compareData?: any[];
  compareConfig?: {
    enable: boolean;
    period: 'previous_period' | 'year_over_year';
  };
  annotations?: Array<{
    type: 'event' | 'annotation' | 'milestone';
    label: string;
    time: string | number;
    color?: string;
  }>;
  drillDownDimensions?: string[];
  onDrillDown?: (dimension: string) => void;
}

const OptimizedChart: React.FC<OptimizedChartProps> = ({
  chartType,
  data,
  xField = 'timestamp',
  yField = 'value',
  seriesField,
  title,
  showLegend = true,
  maxDataPoints = 10000,
  targetDataPoints = 1000,
  autoDownsample = true,
  autoRenderer = true,
  onDataClick,
  height = 300,
  theme = 'light',
  compareData,
  compareConfig,
  annotations = [],
  drillDownDimensions = [],
  onDrillDown,
}) => {
  const chartRef = useRef<ReactECharts>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [drillDownMenu, setDrillDownMenu] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const checkVisibility = () => setIsVisible(isPageVisible());
    const interval = setInterval(checkVisibility, 1000);
    return () => clearInterval(interval);
  }, []);

  const downsampledResult = useMemo(() => {
    if (!autoDownsample || !data || data.length === 0) {
      return {
        data,
        compressed: false,
        method: 'none',
        originalCount: data?.length || 0,
        finalCount: data?.length || 0,
        compressionRatio: 0,
      };
    }

    const formatted: DataPoint[] = data.map((d) => ({
      x: d[xField] || d['x'] || d['timestamp'],
      y: d[yField] || d['y'] || d['value'],
      ...d,
    }));

    return smartDownsample(formatted, maxDataPoints, targetDataPoints);
  }, [data, xField, yField, autoDownsample, maxDataPoints, targetDataPoints]);

  const renderer = useMemo(() => {
    if (!autoRenderer) return 'canvas';
    return getRendererForDataSize(downsampledResult.finalCount);
  }, [downsampledResult.finalCount, autoRenderer]);

  const seriesData = useMemo(() => {
    const chartData = downsampledResult.data;

    if (seriesField) {
      const seriesMap = new Map<string, any[]>();

      for (const point of chartData) {
        const seriesName = point[seriesField] || 'default';
        if (!seriesMap.has(seriesName)) {
          seriesMap.set(seriesName, []);
        }
        seriesMap.get(seriesName)!.push(point);
      }

      return Array.from(seriesMap.entries()).map(([name, series]) => ({
        name,
        type: chartType === 'area' ? 'line' : chartType,
        smooth: chartType === 'line' || chartType === 'area',
        areaStyle: chartType === 'area' ? {} : undefined,
        data: series.map((p) => [p[xField] || p.x, p[yField] || p.y]),
      }));
    }

    const baseSeries = {
      type: chartType === 'area' ? 'line' : chartType,
      smooth: chartType === 'line' || chartType === 'area',
      areaStyle: chartType === 'area' ? {} : undefined,
      data: chartData.map((p) => [p[xField] || p.x, p[yField] || p.y]),
    };

    if (compareConfig?.enable && compareData && compareData.length > 0) {
      return [
        baseSeries,
        {
          name: compareConfig.period === 'previous_period' ? '上期' : '去年同期',
          type: 'line',
          lineStyle: { type: 'dashed', opacity: 0.6 },
          itemStyle: { opacity: 0.6 },
          data: compareData.map((p) => [p[xField] || p['x'], p[yField] || p['y']]),
        },
      ];
    }

    return [baseSeries];
  }, [downsampledResult.data, chartType, seriesField, xField, yField, compareConfig, compareData]);

  const markLineData = useMemo(() => {
    if (annotations.length === 0) return undefined;

    return annotations.map((ann) => ({
      xAxis: ann.time,
      label: {
        formatter: ann.label,
        color: '#fff',
      },
      lineStyle: {
        color: ann.color || '#ef4444',
        type: 'dashed',
      },
    }));
  }, [annotations]);

  const option: echarts.EChartsOption = {
    title: title ? {
      text: title,
      left: 'center',
      top: 5,
      textStyle: { fontSize: 14, color: theme === 'dark' ? '#fff' : '#374151' },
    } : undefined,

    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      backgroundColor: theme === 'dark' ? '#1f2937' : '#fff',
      borderColor: theme === 'dark' ? '#374151' : '#e5e7eb',
      textStyle: { color: theme === 'dark' ? '#fff' : '#374151' },
    },

    legend: showLegend ? {
      top: title ? 35 : 5,
      textStyle: { color: theme === 'dark' ? '#9ca3af' : '#6b7280' },
    } : undefined,

    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: showLegend ? (title ? 70 : 40) : (title ? 50 : 20),
      containLabel: true,
    },

    xAxis: {
      type: 'time',
      axisLabel: {
        color: theme === 'dark' ? '#9ca3af' : '#6b7280',
        formatter: (value: number) => {
          const date = new Date(value);
          if (date.getHours() === 0 && date.getMinutes() === 0) {
            return `${date.getMonth() + 1}/${date.getDate()}`;
          }
          return `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`;
        },
      },
      splitLine: { show: false },
    },

    yAxis: {
      type: 'value',
      axisLabel: { color: theme === 'dark' ? '#9ca3af' : '#6b7280' },
      splitLine: {
        lineStyle: { color: theme === 'dark' ? '#374151' : '#f3f4f6' },
      },
    },

    series: seriesData,

    dataZoom: downsampledResult.compressed ? [
      {
        type: 'inside',
        start: 0,
        end: 100,
      },
      {
        type: 'slider',
        start: 0,
        end: 100,
        height: 20,
        bottom: 5,
      },
    ] : undefined,

    markLine: markLineData ? {
      silent: true,
      symbol: 'none',
      data: markLineData,
    } : undefined,
  };

  const handleEvents = useCallback((params: any) => {
    if (onDataClick) {
      onDataClick(params);
    }

    if (drillDownDimensions.length > 0 && params.componentType === 'series') {
      setDrillDownMenu({
        x: params.event.offsetX,
        y: params.event.offsetY,
      });
    }
  }, [onDataClick, drillDownDimensions.length]);

  if (!isVisible && data && data.length > 5000) {
    return (
      <div
        style={{ height }}
        className="bg-gray-100 dark:bg-gray-800 rounded-lg flex items-center justify-center text-gray-400"
      >
        <div className="text-center">
          <div className="text-lg font-medium">图表已暂停</div>
          <div className="text-sm mt-1">切回标签页恢复渲染</div>
          <div className="text-xs mt-2 text-gray-500">
            {data.length} 个数据点，{renderer} 渲染器
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <ReactECharts
        ref={chartRef}
        option={option}
        renderer={renderer}
        style={{ height }}
        notMerge={true}
        lazyUpdate={true}
        opts={{ renderer }}
        onEvents={{ click: handleEvents }}
      />

      {downsampledResult.compressed && (
        <div className="absolute top-2 right-2 text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded">
          已降采样: {(downsampledResult.compressionRatio * 100).toFixed(0)}%
          ({downsampledResult.originalCount} → {downsampledResult.finalCount})
        </div>
      )}

      {drillDownMenu && drillDownDimensions.length > 0 && (
        <div
          style={{ left: drillDownMenu.x, top: drillDownMenu.y }}
          className="absolute z-10 bg-white shadow-lg rounded-lg border border-gray-200 overflow-hidden"
        >
          <div className="px-3 py-2 text-sm font-medium border-b border-gray-100">
            下钻维度
          </div>
          {drillDownDimensions.map((dim) => (
            <button
              key={dim}
              onClick={() => {
                if (onDrillDown) onDrillDown(dim);
                setDrillDownMenu(null);
              }}
              className="block w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
            >
              {dim}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

export default OptimizedChart;
