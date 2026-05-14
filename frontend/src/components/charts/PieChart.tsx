import React from 'react';
import ReactECharts from 'echarts-for-react';
import { ChartData, ChartConfig } from '../types';

interface PieChartProps {
  data: ChartData;
  height?: number;
  onClick?: (params: unknown) => void;
}

export const PieChart: React.FC<PieChartProps> = ({ data, height = 300, onClick }) => {
  const { data: rows, fieldMapping } = data;

  if (!rows || rows.length === 0) {
    return <div className="flex items-center justify-center h-full text-gray-500">暂无数据</div>;
  }

  const categoryField = fieldMapping?.categoryField || 'name';
  const valueField = fieldMapping?.valueField || 'value';
  const donut = fieldMapping?.donut;
  const rose = fieldMapping?.rose;

  const chartData = rows.map((row: Record<string, unknown>) => ({
    name: String(row[categoryField]),
    value: Number(row[valueField]) || 0,
  }));

  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#06b6d4', '#84cc16'];

  const option = {
    tooltip: {
      trigger: 'item',
      backgroundColor: 'rgba(255, 255, 255, 0.95)',
      borderColor: '#e5e7eb',
      borderWidth: 1,
      textStyle: { color: '#374151' },
      formatter: '{b}: {c} ({d}%)',
    },
    legend: {
      orient: 'vertical' as const,
      right: '5%',
      top: 'center',
      textStyle: { color: '#6b7280' },
    },
    series: [
      {
        name: '',
        type: 'pie',
        radius: donut ? ['50%', '70%'] : '70%',
        center: ['40%', '50%'],
        roseType: rose ? 'area' : undefined,
        data: chartData,
        itemStyle: {
          borderRadius: 4,
          borderColor: '#fff',
          borderWidth: 2,
        },
        label: {
          show: !donut,
          formatter: '{b}\n{d}%',
          color: '#374151',
        },
        emphasis: {
          itemStyle: {
            shadowBlur: 10,
            shadowOffsetX: 0,
            shadowColor: 'rgba(0, 0, 0, 0.5)',
          },
        },
      },
    ],
    color: colors,
  };

  return (
    <ReactECharts
      option={option}
      style={{ height }}
      onEvents={onClick ? { click: onClick as () => void } : {}}
    />
  );
};

export default PieChart;
