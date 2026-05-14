import React from 'react';
import ReactECharts from 'echarts-for-react';
import { ChartData, ChartConfig } from '../types';

interface BarChartProps {
  data: ChartData;
  height?: number;
  onClick?: (params: unknown) => void;
}

export const BarChart: React.FC<BarChartProps> = ({ data, height = 300, onClick }) => {
  const { data: rows, fieldMapping } = data;

  if (!rows || rows.length === 0) {
    return <div className="flex items-center justify-center h-full text-gray-500">暂无数据</div>;
  }

  const xField = fieldMapping?.xField || 'x';
  const yField = fieldMapping?.yField || 'y';
  const seriesField = fieldMapping?.seriesField;
  const stacked = fieldMapping?.stacked;

  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

  let option: Record<string, unknown> = {
    tooltip: {
      trigger: 'axis',
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: '#e5e7eb',
      borderWidth: 1,
      textStyle: { color: '#374151' },
    },
    legend: {
      data: [],
      textStyle: { color: '#6b7280' },
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      top: '15%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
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

    (option.legend as { data: string[] }).data = Array.from(seriesMap.keys());

    let colorIndex = 0;
    seriesMap.forEach((seriesData, seriesName) => {
      const data = xValues.map(x => seriesData[String(x)] ?? 0);
      (option.series as unknown[]).push({
        name: seriesName,
        type: 'bar',
        stack: stacked ? 'total' : undefined,
        data,
        itemStyle: {
          color: colors[colorIndex % colors.length],
          borderRadius: stacked ? 0 : [4, 4, 0, 0],
        },
      });
      colorIndex++;
    });
  } else {
    (option.series as unknown[]).push({
      type: 'bar',
      data: rows.map((row: Record<string, unknown>) => row[yField]),
      itemStyle: {
        color: '#3b82f6',
        borderRadius: [4, 4, 0, 0],
      },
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

export default BarChart;
