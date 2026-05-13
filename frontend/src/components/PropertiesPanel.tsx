import React from 'react';
import { useFormDesigner } from '../context/FormDesignerContext';
import type { FormFieldConfig } from '../types';

interface PropertiesPanelProps {}

const PropertiesPanel: React.FC<PropertiesPanelProps> = () => {
  const { state, updateField, deleteField, copyField } = useFormDesigner();
  const selectedField = state.fields.find((f) => f.id === state.selectedFieldId);

  if (!selectedField) {
    return (
      <div className="w-80 bg-gray-50 border-l border-gray-200 p-4">
        <div className="text-center text-gray-500 mt-8">
          <p>选择一个字段以编辑属性</p>
        </div>
      </div>
    );
  }

  const { type, config } = selectedField;

  const handleConfigChange = (key: keyof FormFieldConfig, value: any) => {
    updateField(selectedField.id, { [key]: value });
  };

  const handleOptionChange = (index: number, key: 'value' | 'label', value: string) => {
    const newOptions = [...(config.options || [])];
    newOptions[index] = { ...newOptions[index], [key]: value };
    updateField(selectedField.id, { options: newOptions });
  };

  const addOption = () => {
    const newOptions = [...(config.options || [])];
    newOptions.push({
      value: `option${newOptions.length + 1}`,
      label: `选项${newOptions.length + 1}`,
    });
    updateField(selectedField.id, { options: newOptions });
  };

  const removeOption = (index: number) => {
    const newOptions = (config.options || []).filter((_, i) => i !== index);
    updateField(selectedField.id, { options: newOptions });
  };

  return (
    <div className="w-80 bg-gray-50 border-l border-gray-200 overflow-y-auto">
      <div className="p-4 border-b border-gray-200">
        <h3 className="text-lg font-medium text-gray-900">属性设置</h3>
        <p className="text-sm text-gray-500 mt-1">字段类型: {type}</p>
      </div>

      <div className="p-4 space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            字段标签
          </label>
          <input
            type="text"
            value={config.label || ''}
            onChange={(e) => handleConfigChange('label', e.target.value)}
            className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
          />
        </div>

        {['text', 'textarea', 'number', 'email'].includes(type) && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              占位符
            </label>
            <input
              type="text"
              value={config.placeholder || ''}
              onChange={(e) => handleConfigChange('placeholder', e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        )}

        <div className="flex items-center">
          <input
            type="checkbox"
            id="required"
            checked={config.required || false}
            onChange={(e) => handleConfigChange('required', e.target.checked)}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
          />
          <label htmlFor="required" className="ml-2 block text-sm text-gray-700">
            必填项
          </label>
        </div>

        {type === 'text' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                最小长度
              </label>
              <input
                type="number"
                value={config.minLength || 0}
                onChange={(e) => handleConfigChange('minLength', parseInt(e.target.value) || 0)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                最大长度
              </label>
              <input
                type="number"
                value={config.maxLength || 255}
                onChange={(e) => handleConfigChange('maxLength', parseInt(e.target.value) || 255)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </>
        )}

        {type === 'textarea' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              行数
            </label>
            <input
              type="number"
              value={config.rows || 4}
              onChange={(e) => handleConfigChange('rows', parseInt(e.target.value) || 4)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        )}

        {type === 'number' && (
          <>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                最小值
              </label>
              <input
                type="number"
                value={config.min ?? ''}
                onChange={(e) => handleConfigChange('min', e.target.value ? parseFloat(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="不限"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                最大值
              </label>
              <input
                type="number"
                value={config.max ?? ''}
                onChange={(e) => handleConfigChange('max', e.target.value ? parseFloat(e.target.value) : null)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="不限"
              />
            </div>
          </>
        )}

        {['radio', 'checkbox', 'select'].includes(type) && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              选项
            </label>
            <div className="space-y-2">
              {config.options?.map((option, index) => (
                <div key={index} className="flex space-x-2">
                  <input
                    type="text"
                    value={option.value}
                    onChange={(e) => handleOptionChange(index, 'value', e.target.value)}
                    placeholder="值"
                    className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  />
                  <input
                    type="text"
                    value={option.label}
                    onChange={(e) => handleOptionChange(index, 'label', e.target.value)}
                    placeholder="显示文字"
                    className="flex-1 px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                  />
                  <button
                    onClick={() => removeOption(index)}
                    className="px-2 text-red-600 hover:text-red-800"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <button
              onClick={addOption}
              className="mt-2 text-sm text-blue-600 hover:text-blue-800"
            >
              + 添加选项
            </button>
          </div>
        )}

        {type === 'text' && (
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              正则表达式验证
            </label>
            <input
              type="text"
              value={config.pattern || ''}
              onChange={(e) => handleConfigChange('pattern', e.target.value)}
              placeholder="例如: ^[0-9]+$"
              className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
            <input
              type="text"
              value={config.patternMessage || ''}
              onChange={(e) => handleConfigChange('patternMessage', e.target.value)}
              placeholder="验证失败提示信息"
              className="mt-2 w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        )}

        {type === 'file' && (
          <>
            <div className="flex items-center">
              <input
                type="checkbox"
                id="multiple"
                checked={config.multiple || false}
                onChange={(e) => handleConfigChange('multiple', e.target.checked)}
                className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
              />
              <label htmlFor="multiple" className="ml-2 block text-sm text-gray-700">
                允许多文件
              </label>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                最大文件大小 (MB)
              </label>
              <input
                type="number"
                value={((config.maxSize || 10 * 1024 * 1024) / (1024 * 1024)).toFixed(0)}
                onChange={(e) =>
                  handleConfigChange('maxSize', parseInt(e.target.value) * 1024 * 1024)
                }
                className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </>
        )}
      </div>

      <div className="p-4 border-t border-gray-200 space-y-2">
        <button
          onClick={() => copyField(selectedField.id)}
          className="w-full px-4 py-2 text-sm font-medium text-gray-700 bg-white border border-gray-300 rounded-md hover:bg-gray-50"
        >
          复制字段
        </button>
        <button
          onClick={() => deleteField(selectedField.id)}
          className="w-full px-4 py-2 text-sm font-medium text-red-600 bg-white border border-red-300 rounded-md hover:bg-red-50"
        >
          删除字段
        </button>
      </div>
    </div>
  );
};

export default PropertiesPanel;
