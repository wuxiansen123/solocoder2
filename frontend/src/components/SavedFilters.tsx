import React, { useState } from 'react';
import { UserFilter } from '../types';

interface SavedFiltersProps {
  filters: UserFilter[];
  activeFilterId: string | null;
  onApply: (filter: UserFilter) => void;
  onDelete: (filterId: string) => void;
  onSave: (name: string) => void;
}

const SavedFilters: React.FC<SavedFiltersProps> = ({
  filters,
  activeFilterId,
  onApply,
  onDelete,
  onSave,
}) => {
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [newFilterName, setNewFilterName] = useState('');

  const handleSave = () => {
    if (newFilterName.trim()) {
      onSave(newFilterName.trim());
      setNewFilterName('');
      setShowSaveModal(false);
    }
  };

  return (
    <div className="mt-4 flex items-center space-x-2 flex-wrap gap-2">
      <span className="text-sm text-gray-600">常用筛选:</span>

      <button
        onClick={() => setShowSaveModal(true)}
        className={`px-3 py-1 rounded-full text-sm border ${
          activeFilterId === null
            ? 'bg-blue-500 text-white border-blue-500'
            : 'border-gray-300 text-gray-600 hover:bg-gray-50'
        }`}
      >
        全部
      </button>

      {filters.map((filter) => (
        <div key={filter.id} className="flex items-center group">
          <button
            onClick={() => onApply(filter)}
            className={`px-3 py-1 rounded-full text-sm border ${
              activeFilterId === filter.id
                ? 'bg-blue-500 text-white border-blue-500'
                : 'border-gray-300 text-gray-600 hover:bg-gray-50'
            }`}
          >
            {filter.name}
          </button>
          <button
            onClick={() => onDelete(filter.id)}
            className="ml-1 text-gray-400 hover:text-red-500 opacity-0 group-hover:opacity-100"
          >
            ✕
          </button>
        </div>
      ))}

      {filters.length < 10 && (
        <button
          onClick={() => setShowSaveModal(true)}
          className="px-3 py-1 rounded-full text-sm border border-dashed border-gray-300 text-gray-500 hover:border-gray-400"
        >
          + 保存当前筛选
        </button>
      )}

      {showSaveModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-medium mb-4">保存筛选条件</h3>
            <input
              type="text"
              className="input mb-4"
              placeholder="筛选条件名称"
              value={newFilterName}
              onChange={(e) => setNewFilterName(e.target.value)}
              autoFocus
            />
            <p className="text-xs text-gray-500 mb-4">
              最多保存10个常用筛选条件
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowSaveModal(false)}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button onClick={handleSave} className="btn btn-primary">
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default SavedFilters;
