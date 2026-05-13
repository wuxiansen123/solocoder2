import React, { useState, useEffect } from 'react';
import { BoardColumn } from '../types';
import { Priority } from '../types';

interface FilterPanelProps {
  columns: BoardColumn[];
  filters: Record<string, string[] | string | null>;
  onApply: (filters: Record<string, string[] | string | null>) => void;
  onClose: () => void;
}

const FilterPanel: React.FC<FilterPanelProps> = ({
  columns,
  filters,
  onApply,
  onClose,
}) => {
  const [selectedPriorities, setSelectedPriorities] = useState<Priority[]>(
    (filters.priority as Priority[]) || []
  );
  const [selectedColumns, setSelectedColumns] = useState<string[]>(
    (filters.columnIds as string[]) || []
  );
  const [startDate, setStartDate] = useState((filters.startDate as string) || '');
  const [endDate, setEndDate] = useState((filters.endDate as string) || '');

  const priorities: { value: Priority; label: string }[] = [
    { value: 'urgent', label: '紧急' },
    { value: 'high', label: '高' },
    { value: 'medium', label: '中' },
    { value: 'low', label: '低' },
  ];

  const togglePriority = (priority: Priority) => {
    setSelectedPriorities((prev) =>
      prev.includes(priority)
        ? prev.filter((p) => p !== priority)
        : [...prev, priority]
    );
  };

  const toggleColumn = (columnId: string) => {
    setSelectedColumns((prev) =>
      prev.includes(columnId)
        ? prev.filter((c) => c !== columnId)
        : [...prev, columnId]
    );
  };

  const handleApply = () => {
    const newFilters: Record<string, string[] | string | null> = {};

    if (selectedPriorities.length > 0) {
      newFilters.priority = selectedPriorities;
    }

    if (selectedColumns.length > 0) {
      newFilters.columnIds = selectedColumns;
    }

    if (startDate) {
      newFilters.startDate = startDate;
    }

    if (endDate) {
      newFilters.endDate = endDate;
    }

    onApply(newFilters);
    onClose();
  };

  const handleClear = () => {
    setSelectedPriorities([]);
    setSelectedColumns([]);
    setStartDate('');
    setEndDate('');
    onApply({});
    onClose();
  };

  return (
    <div className="mt-4 p-4 bg-gray-50 rounded-lg">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            优先级
          </label>
          <div className="space-y-2">
            {priorities.map((p) => (
              <label key={p.value} className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedPriorities.includes(p.value)}
                  onChange={() => togglePriority(p.value)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <span className="ml-2 text-sm text-gray-700">{p.label}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            列
          </label>
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {columns.map((column) => (
              <label key={column.id} className="flex items-center">
                <input
                  type="checkbox"
                  checked={selectedColumns.includes(column.id)}
                  onChange={() => toggleColumn(column.id)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <span className="ml-2 text-sm text-gray-700">{column.name}</span>
              </label>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            开始日期
          </label>
          <input
            type="date"
            className="input"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            结束日期
          </label>
          <input
            type="date"
            className="input"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      <div className="flex justify-end space-x-3 mt-4 pt-4 border-t">
        <button onClick={handleClear} className="btn btn-secondary text-sm">
          清除筛选
        </button>
        <button onClick={handleApply} className="btn btn-primary text-sm">
          应用筛选
        </button>
      </div>
    </div>
  );
};

export default FilterPanel;
