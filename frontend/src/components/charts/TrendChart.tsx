import React from 'react';
import ReactECharts from 'echarts-for-react';
import { ChartData, ChartConfig } from '../types';

interface TrendChartProps {
  data: ChartData;
  height?: number;
}

export const TrendChart: React.FC<TrendChartProps> = ({ data, height = 120 }) => {
  const { data: rows, fieldMapping, currentValue, changeInfo } = data;

  if (!rows || rows.length === 0) {
    return <div className="flex items-center justify-center h-full text-gray-500">暂无数据</div>;
  }

  const xField = fieldMapping?.xField || 'x';
  const yField = fieldMapping?.yField || 'y';

  const values = rows.map((row: Record<string, unknown>) => Number(row[yField]) || 0);
  const maxVal = Math.max(...values, 1);
  const minVal = Math.min(...values, 0);
  const isPositive = changeInfo?.isPositive ?? values[values.length - 1] >= values[0];

  const color = isPositive ? '#22c55e' : '#ef4444';

  const option = {
    grid: {
      left: 0,
      right: 0,
      top: 0,
      bottom: 0,
    },
    xAxis: {
      type: 'category',
      show: false,
      data: rows.map((row: Record<string, unknown>) => row[xField]),
    },
    yAxis: {
      type: 'value',
      show: false,
      min: minVal * 0.9,
      max: maxVal * 1.1,
    },
    series: [
      {
        type: 'line',
        data: values,
        smooth: true,
        symbol: 'none',
        lineStyle: {
          width: 2,
          color,
        },
        areaStyle: {
          color: {
            type: 'linear',
            x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [
              { offset: 0, color: color + '60' },
              { offset: 1, color: color + '10' },
            ],
          },
        },
      },
    ],
  };

  return (
    <div className="h-full">
      <ReactECharts
        option={option}
        style={{ height }}
        opts={{ renderer: 'canvas' }}
      />
    </div>
  );
};

export default TrendChart;
