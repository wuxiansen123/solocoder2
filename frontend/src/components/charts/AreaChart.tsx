import React from 'react';
import ReactECharts from 'echarts-for-react';
import { ChartData, ChartConfig } from '../types';

interface AreaChartProps {
  data: ChartData;
  height?: number;
  onClick?: (params: unknown) => void;
}

export const AreaChart: React.FC<AreaChartProps> = ({ data, height = 300, onClick }) => {
  const { data: rows, fieldMapping } = data;

  if (!rows || rows.length === 0) {
    return <div className="flex items-center justify-center h-full text-gray-500">暂无数据</div>;
  }

  const xField = fieldMapping?.xField || 'x';
  const yField = fieldMapping?.yField || 'y';
  const seriesField = fieldMapping?.seriesField;
  const stacked = fieldMapping?.stacked;

  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

  let option: Record<string, unknown> = {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: '#e5e7eb',
      borderWidth: 1,
      textStyle: { color: '#374151' },
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '10%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: rows.map((row: Record<string, unknown>) => row[xField]),
      axisLabel: {
        color: '#6b7280',
        fontSize: 11,
      },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#6b7280',
        fontSize: 11,
      },
      splitLine: {
        lineStyle: {
          color: '#f3f4f6',
        },
      },
    },
    series: [],
  };

  if (seriesField) {
    const seriesMap = new Map<string, Record<string, unknown>>();
    const xValues = Array.from(new Set(rows.map((r: Record<string, unknown>) => r[xField])));

    rows.forEach((row: Record<string, unknown>) => {
      const seriesName = String(row[seriesField]);
      if (!seriesMap.has(seriesName)) {
        seriesMap.set(seriesName, {});
      }
      const seriesData = seriesMap.get(seriesName) as Record<string, unknown>;
      seriesData[String(row[xField])] = row[yField];
    });

    let colorIndex = 0;
    seriesMap.forEach((seriesData, seriesName) => {
      const data = xValues.map(x => seriesData[String(x)] ?? 0);
      (option.series as unknown[]).push({
        name: seriesName,
        type: 'line',
        stack: stacked ? 'total' : undefined,
        smooth: true,
        data,
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: colors[colorIndex % colors.length] + '80' },
              { offset: 1, color: colors[colorIndex % colors.length] + '10' },
            ],
          },
        },
        lineStyle: {
          width: 2,
          color: colors[colorIndex % colors.length],
        },
        symbol: 'none',
      });
      colorIndex++;
    });
  } else {
    (option.series as unknown[]).push({
      type: 'line',
      smooth: true,
      data: rows.map((row: Record<string, unknown>) => row[yField]),
      areaStyle: {
        color: {
          type: 'linear',
          x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: '#3b82f680' },
            { offset: 1, color: '#3b82f610' },
          ],
        },
      },
      lineStyle: { width: 2, color: '#3b82f6' },
      symbol: 'none',
    });
  }

  return (
    <ReactECharts
      option={option}
      style={{ height }}
      onEvents={onClick ? { click: onClick as () => void } : {}}
    />
  );
};

export default AreaChart;
