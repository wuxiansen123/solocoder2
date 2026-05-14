import React, { useEffect, useState, useCallback } from 'react';
import { Layout } from 'react-grid-layout';
import { Responsive, WidthProvider } from 'react-grid-layout';
import 'react-grid-layout/css/styles.css';
import 'react-resizable/css/styles.css';
import { Dashboard, Chart, ChartData } from '../types';
import ChartContainer from './ChartContainer';
import { onDashboardData, offDashboardData, joinDashboard, leaveDashboard } from '../services/socket';

const ResponsiveGridLayout = WidthProvider(Responsive);

interface DashboardViewerProps {
  dashboard: Dashboard;
  onChartData: Record<string, ChartData>;
  onChartRefresh: (chartId: string) => void;
  onChartSettings: (chart: Chart) => void;
  onDataPointClick?: (chartId: string, params: unknown) => void;
  isEditable?: boolean;
}

export const DashboardViewer: React.FC<DashboardViewerProps> = ({
  dashboard,
  onChartData,
  onChartRefresh,
  onChartSettings,
  onDataPointClick,
  isEditable = false,
}) => {
  const charts = dashboard.charts || [];

  const layout: Layout[] = charts.map((chart) => ({
    i: chart.id,
    x: chart.gridX,
    y: chart.gridY,
    w: chart.gridW,
    h: chart.gridH,
  }));

  const handleDataPointClick = useCallback(
    (chartId: string, params: unknown) => {
      if (onDataPointClick) {
        onDataPointClick(chartId, params);
      }
    },
    [onDataPointClick]
  );

  return (
    <div className="h-full">
      <ResponsiveGridLayout
        className="layout"
        layouts={{ lg: layout }}
        breakpoints={{ lg: 1200, md: 996, sm: 768, xs: 480, xxs: 0 }}
        cols={{ lg: 12, md: 10, sm: 6, xs: 4, xxs: 2 }}
        rowHeight={60}
        margin={[16, 16]}
        containerPadding={[16, 16]}
        isDraggable={isEditable}
        isResizable={isEditable}
        useCSSTransforms={true}
      >
        {charts.map((chart) => (
          <div key={chart.id} className="h-full">
            <ChartContainer
              chart={chart}
              chartData={onChartData[chart.id]}
              onRefresh={() => onChartRefresh(chart.id)}
              onSettings={() => onChartSettings(chart)}
              onDataPointClick={(params) => handleDataPointClick(chart.id, params)}
            />
          </div>
        ))}
      </ResponsiveGridLayout>
    </div>
  );
};

export default DashboardViewer;
