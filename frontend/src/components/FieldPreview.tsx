import React from 'react';
import type { FormField, FormFieldConfig } from '../types';

interface FieldPreviewProps {
  field: FormField;
  isSelected?: boolean;
  onClick?: () => void;
  disabled?: boolean;
}

const FieldPreview: React.FC<FieldPreviewProps> = ({
  field,
  isSelected,
  onClick,
  disabled = false,
}) => {
  const { type, config } = field;

  const baseInputClass = 'block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500 disabled:bg-gray-100';

  const renderField = () => {
    switch (type) {
      case 'text':
        return (
          <input
            type="text"
            placeholder={config.placeholder}
            className={baseInputClass}
            disabled={disabled}
          />
        );

      case 'textarea':
        return (
          <textarea
            placeholder={config.placeholder}
            rows={config.rows || 4}
            className={baseInputClass}
            disabled={disabled}
          />
        );

      case 'radio':
        return (
          <div className="space-y-2">
            {config.options?.map((option, index) => (
              <label key={index} className="flex items-center">
                <input
                  type="radio"
                  name={field.id}
                  value={option.value}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                  disabled={disabled}
                />
                <span className="ml-2 text-sm text-gray-700">{option.label}</span>
              </label>
            ))}
          </div>
        );

      case 'checkbox':
        return (
          <div className="space-y-2">
            {config.options?.map((option, index) => (
              <label key={index} className="flex items-center">
                <input
                  type="checkbox"
                  value={option.value}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 rounded border-gray-300"
                  disabled={disabled}
                />
                <span className="ml-2 text-sm text-gray-700">{option.label}</span>
              </label>
            ))}
          </div>
        );

      case 'select':
        return (
          <select
            className={baseInputClass}
            disabled={disabled}
            defaultValue=""
          >
            <option value="" disabled>
              {config.placeholder || '请选择'}
            </option>
            {config.options?.map((option, index) => (
              <option key={index} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );

      case 'date':
        return (
          <input
            type="date"
            className={baseInputClass}
            disabled={disabled}
            min={config.minDate}
            max={config.maxDate}
          />
        );

      case 'number':
        return (
          <input
            type="number"
            placeholder={config.placeholder}
            className={baseInputClass}
            disabled={disabled}
            min={config.min}
            max={config.max}
            step={config.step}
          />
        );

      case 'email':
        return (
          <input
            type="email"
            placeholder={config.placeholder}
            className={baseInputClass}
            disabled={disabled}
          />
        );

      case 'file':
        return (
          <input
            type="file"
            className={baseInputClass}
            disabled={disabled}
            multiple={config.multiple}
            accept={config.allowedTypes?.join(',')}
          />
        );

      default:
        return null;
    }
  };

  return (
    <div
      onClick={onClick}
      className={`p-4 rounded-lg border-2 transition-colors cursor-pointer ${
        isSelected
          ? 'border-blue-500 bg-blue-50'
          : 'border-gray-200 hover:border-gray-300 bg-white'
      }`}
    >
      <div className="flex items-center justify-between mb-2">
        <label className="block text-sm font-medium text-gray-700">
          {config.label || field.type}
          {config.required && <span className="text-red-500 ml-1">*</span>}
        </label>
        {isSelected && (
          <span className="text-xs text-blue-600">已选中</span>
        )}
      </div>
      {renderField()}
    </div>
  );
};

export default FieldPreview;
