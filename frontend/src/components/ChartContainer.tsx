import React, { useState, useEffect } from 'react';
import { Maximize2, RefreshCw, Settings, Loader2 } from 'lucide-react';
import { ChartData, Chart } from '../types';
import LineChart from './charts/LineChart';
import BarChart from './charts/BarChart';
import PieChart from './charts/PieChart';
import AreaChart from './charts/AreaChart';
import TableChart from './charts/TableChart';
import MetricCard from './charts/MetricCard';
import TrendChart from './charts/TrendChart';

interface ChartContainerProps {
  chart: Chart;
  chartData?: ChartData;
  isLoading?: boolean;
  onRefresh?: () => void;
  onSettings?: () => void;
  onDataPointClick?: (params: unknown) => void;
}

export const ChartContainer: React.FC<ChartContainerProps> = ({
  chart,
  chartData,
  isLoading = false,
  onRefresh,
  onSettings,
  onDataPointClick,
}) => {
  const handleClick = (params: unknown) => {
    if (onDataPointClick) {
      onDataPointClick(params);
    }
  };

  const renderChart = () => {
    if (!chartData || chartData.error) {
      return (
        <div className="flex items-center justify-center h-full text-red-500">
          {chartData?.error || '加载失败'}
        </div>
      );
    }

    switch (chart.chartType) {
      case 'line':
        return <LineChart data={chartData} height={250} onClick={handleClick} />;
      case 'bar':
        return <BarChart data={chartData} height={250} onClick={handleClick} />;
      case 'pie':
        return <PieChart data={chartData} height={250} onClick={handleClick} />;
      case 'area':
        return <AreaChart data={chartData} height={250} onClick={handleClick} />;
      case 'table':
        return <TableChart data={chartData} height={250} />;
      case 'metric':
        return <MetricCard data={chartData} title={chart.title} />;
      case 'trend':
        return (
          <div className="h-full flex flex-col">
            <div className="flex-1">
              <TrendChart data={chartData} height={100} />
            </div>
            {chartData.currentValue !== undefined && (
              <div className="text-center py-2">
                <span className="text-2xl font-bold text-gray-900">
                  {typeof chartData.currentValue.toLocaleString()}
                </span>
                {chartData.fieldMapping?.unit && (
                  <span className="text-sm text-gray-500 ml-1">
                    {chartData.fieldMapping.unit}
                  </span>
                )}
              </div>
            )}
          </div>
        );
      default:
        return <div className="flex items-center justify-center h-full text-gray-500">未知图表类型</div>;
    }
  };

  return (
    <div className="h-full flex flex-col bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 bg-gray-50">
        <h3 className="text-sm font-medium text-gray-700 truncate">{chart.title}</h3>
        <div className="flex items-center gap-1">
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="p-1.5 rounded hover:bg-gray-200 transition"
              title="刷新"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 text-blue-600 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 text-gray-500" />
              )}
            </button>
          )}
          {onSettings && (
            <button
              onClick={onSettings}
              className="p-1.5 rounded hover:bg-gray-200 transition"
              title="设置"
            >
              <Settings className="w-4 h-4 text-gray-500" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 p-3 overflow-hidden">
        {isLoading && !chartData ? (
          <div className="h-full">
            <div className="chart-skeleton h-full rounded" />
          </div>
        ) : (
          renderChart()
        )}
      </div>

      {chartData?.changeInfo && chart.chartType !== 'metric' && (
        <div className="px-4 py-1 border-t border-gray-100 text-xs">
          <span className={chartData.changeInfo.isPositive ? 'text-green-600' : 'text-red-600'}>
          {chartData.changeInfo.isPositive ? '↑' : '↓'}
          {Math.abs(chartData.changeInfo.changePercent)}%
          </span>
          <span className="text-gray-400 ml-1">较上次</span>
        </div>
      )}
    </div>
  );
};

export default ChartContainer;
