import React from 'react';
import ReactECharts from 'echarts-for-react';
import { ChartData, ChartConfig } from '../types';

interface LineChartProps {
  data: ChartData;
  height?: number;
  onClick?: (params: unknown) => void;
}

export const LineChart: React.FC<LineChartProps> = ({ data, height = 300, onClick }) => {
  const { data: rows, fieldMapping } = data;
  
  if (!rows || rows.length === 0) {
    return <div className="flex items-center justify-center h-full text-gray-500">暂无数据</div>;
  }

  const xField = fieldMapping?.xField || 'x';
  const yField = fieldMapping?.yField || 'y';
  const seriesField = fieldMapping?.seriesField;
  const smooth = fieldMapping?.smooth !== false;
  const showArea = fieldMapping?.area;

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
    const seriesMap = new Map<string, unknown[]>();
    const xValues = new Set<unknown>();

    rows.forEach((row: Record<string, unknown>) => {
      const seriesName = String(row[seriesField]);
      const xValue = row[xField];
      xValues.add(xValue);
      
      if (!seriesMap.has(seriesName)) {
        seriesMap.set(seriesName, []);
      }
    });

    option.xAxis.data = Array.from(xValues);

    seriesMap.forEach((_, seriesName) => {
      const seriesData = Array.from(xValues).map((xVal) => {
        const row = rows.find((r: Record<string, unknown>) => 
          r[xField] === xVal && String(r[seriesField]) === seriesName
        );
        return row ? row[yField] : null;
      });

      (option.series as unknown[]).push({
        name: seriesName,
        type: 'line',
        smooth,
        data: seriesData,
        areaStyle: showArea ? {} : undefined,
        lineStyle: { width: 2 },
        symbol: 'circle',
        symbolSize: 6,
      });
    });
  } else {
    (option.series as unknown[]).push({
      type: 'line',
      smooth,
      data: rows.map((row: Record<string, unknown>) => row[yField]),
      areaStyle: showArea ? {} : undefined,
      lineStyle: { width: 2, color: '#3b82f6' },
      itemStyle: { color: '#3b82f6' },
      symbol: 'circle',
      symbolSize: 6,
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

export default LineChart;
