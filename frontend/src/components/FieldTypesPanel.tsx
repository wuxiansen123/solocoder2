import React from 'react';
import { FIELD_TYPES } from '../utils/fieldTypes';
import { useFormDesigner } from '../context/FormDesignerContext';

interface FieldTypesPanelProps {}

const FieldTypesPanel: React.FC<FieldTypesPanelProps> = () => {
  const { addField } = useFormDesigner();

  const handleDragStart = (e: React.DragEvent, fieldType: string) => {
    e.dataTransfer.setData('fieldType', fieldType);
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleClick = (fieldType: string) => {
    addField(fieldType);
  };

  return (
    <div className="w-64 bg-gray-50 border-r border-gray-200 overflow-y-auto">
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900">字段类型</h3>
        <p className="text-sm text-gray-500 mt-1">拖拽或点击添加</p>
      </div>

      <div className="p-4 space-y-2">
        {FIELD_TYPES.map((fieldType) => (
          <div
            key={fieldType.type}
            draggable
            onDragStart={(e) => handleDragStart(e, fieldType.type)}
            onClick={() => handleClick(fieldType.type)}
            className="flex items-center p-3 bg-white rounded-lg border border-gray-200 cursor-grab hover:border-blue-300 hover:bg-blue-50 transition-colors"
          >
            <span className="text-2xl mr-3">{fieldType.icon}</span>
            <span className="text-sm font-medium text-gray-700">{fieldType.label}</span>
          </div>
        ))}
      </div>

      <div className="p-4 border-t border-gray-200">
        <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
          <p className="text-sm text-blue-800">
            💡 提示：拖拽字段到画布区域，或点击字段快速添加
          </p>
        </div>
      </div>
    </div>
  );
};

export default FieldTypesPanel;
