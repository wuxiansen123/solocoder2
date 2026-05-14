import React from 'react';
import { TrendingUp, TrendingDown, Minus, Activity, DollarSign, Users, ShoppingCart, Eye, Clock, Zap } from 'lucide-react';
import { ChartData, ChartConfig } from '../types';

interface MetricCardProps {
  data: ChartData;
  title?: string;
}

const iconMap: Record<string, React.ElementType> = {
  Activity,
  DollarSign,
  Users,
  ShoppingCart,
  Eye,
  Clock,
  Zap,
};

export const MetricCard: React.FC<MetricCardProps> = ({ data, title }) => {
  const { data: rows, fieldMapping, changeInfo, currentValue } = data;

  const valueField = fieldMapping?.valueField || fieldMapping?.yField || 'value';
  const unit = fieldMapping?.unit || '';
  const iconName = fieldMapping?.icon;

  let displayValue: string = '-';

  if (currentValue !== undefined && currentValue !== null) {
    displayValue = typeof currentValue === 'number'
      ? currentValue.toLocaleString()
      : String(currentValue);
  } else if (rows && rows.length > 0 && valueField) {
    const firstValue = rows[0][valueField];
    if (firstValue !== undefined && firstValue !== null) {
      displayValue = typeof firstValue === 'number'
        ? firstValue.toLocaleString()
        : String(firstValue);
    }
  }

  const IconComponent = iconName ? iconMap[iconName] : Activity;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center justify-between mb-4">
      <div className="p-3 bg-blue-100 rounded-lg">
        <IconComponent className="w-6 h-6 text-blue-600" />
      </div>
      {changeInfo && (
        <div className={`flex items-center gap-1 text-sm font-medium">
          {changeInfo.isPositive ? (
            <><TrendingUp className="w-4 h-4 text-green-500" />
            <span className="text-green-600">
              +{changeInfo.changePercent}%</span>
          </>
          ) : changeInfo.change === 0 ? (
            <><Minus className="w-4 h-4 text-gray-500" />
            <span className="text-gray-600">0%</span>
          </>
          ) : (
            <><TrendingDown className="w-4 h-4 text-red-500" />
            <span className="text-red-600">
              {changeInfo.changePercent}%</span>
          </>
          )}
        </div>
      )}
    </div>

    <div className="flex-1 flex flex-col justify-center">
      <div className="text-3xl font-bold text-gray-900">
        {displayValue}
        {unit && <span className="text-lg text-gray-500 ml-1">{unit}</span>}
      </div>
      {title && (
        <div className="text-sm text-gray-500 mt-1">{title}</div>
      )}
    </div>
    </div>
  );
};

export default MetricCard;
