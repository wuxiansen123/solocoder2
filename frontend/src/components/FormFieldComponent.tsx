import React from 'react';
import type { FormField, FormFieldConfig } from '../types';

interface FormFieldProps {
  field: FormField;
  value: any;
  error?: string[];
  onChange: (fieldId: string, value: any) => void;
  onBlur: (fieldId: string) => void;
}

const areFieldPropsEqual = (prevProps: FormFieldProps, nextProps: FormFieldProps): boolean => {
  if (prevProps.field.id !== nextProps.field.id) return false;
  if (prevProps.field.type !== nextProps.field.type) return false;

  const prevConfig = prevProps.field.config;
  const nextConfig = nextProps.field.config;

  if (prevConfig?.label !== nextConfig?.label) return false;
  if (prevConfig?.placeholder !== nextConfig?.placeholder) return false;
  if (prevConfig?.required !== nextConfig?.required) return false;
  if (prevConfig?.disabled !== nextConfig?.disabled) return false;
  if (prevConfig?.hidden !== nextConfig?.hidden) return false;

  if (JSON.stringify(prevConfig?.options) !== JSON.stringify(nextConfig?.options)) return false;

  if (prevConfig?.min !== nextConfig?.min) return false;
  if (prevConfig?.max !== nextConfig?.max) return false;
  if (prevConfig?.minLength !== nextConfig?.minLength) return false;
  if (prevConfig?.maxLength !== nextConfig?.maxLength) return false;
  if (prevConfig?.pattern !== nextConfig?.pattern) return false;

  if (JSON.stringify(prevProps.value) !== JSON.stringify(nextProps.value)) return false;

  if (JSON.stringify(prevProps.error) !== JSON.stringify(nextProps.error)) return false;

  return true;
};

const FormTextField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <input
      type="text"
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={config?.placeholder}
      className={baseInputClass}
      maxLength={config?.maxLength}
      disabled={config?.disabled}
    />
  );
});

const FormTextareaField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <textarea
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={config?.placeholder}
      rows={config?.rows || 4}
      className={baseInputClass}
      maxLength={config?.maxLength}
      disabled={config?.disabled}
    />
  );
});

const FormRadioField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;

  return (
    <div className="space-y-2">
      {config?.options?.map((option, index) => (
        <label key={index} className="flex items-center cursor-pointer">
          <input
            type="radio"
            name={field.id}
            value={option.value}
            checked={value === option.value}
            onChange={(e) => onChange(e.target.value)}
            onBlur={onBlur}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
            disabled={config?.disabled}
          />
          <span className="ml-2 text-sm text-gray-700">{option.label}</span>
        </label>
      ))}
    </div>
  );
});

const FormCheckboxField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const currentValue = value || [];

  return (
    <div className="space-y-2">
      {config?.options?.map((option, index) => (
        <label key={index} className="flex items-center cursor-pointer">
          <input
            type="checkbox"
            value={option.value}
            checked={currentValue.includes(option.value)}
            onChange={(e) => {
              if (e.target.checked) {
                onChange([...currentValue, option.value]);
              } else {
                onChange(currentValue.filter((v: string) => v !== option.value));
              }
            }}
            onBlur={onBlur}
            className="h-4 w-4 text-blue-600 focus:ring-blue-500 rounded border-gray-300"
            disabled={config?.disabled}
          />
          <span className="ml-2 text-sm text-gray-700">{option.label}</span>
        </label>
      ))}
    </div>
  );
});

const FormSelectField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <select
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={baseInputClass}
      disabled={config?.disabled}
    >
      <option value="" disabled>
        {config?.placeholder || '请选择'}
      </option>
      {config?.options?.map((option, index) => (
        <option key={index} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
});

const FormDateField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <input
      type="date"
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      className={baseInputClass}
      min={config?.minDate}
      max={config?.maxDate}
      disabled={config?.disabled}
    />
  );
});

const FormNumberField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <input
      type="number"
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={config?.placeholder}
      className={baseInputClass}
      min={config?.min}
      max={config?.max}
      step={config?.step}
      disabled={config?.disabled}
    />
  );
});

const FormEmailField: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (value: any) => void;
  onBlur: () => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
    hasError
      ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
      : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
  }`;

  return (
    <input
      type="email"
      id={field.id}
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      placeholder={config?.placeholder}
      className={baseInputClass}
      disabled={config?.disabled}
    />
  );
});

const FormFieldComponent: React.FC<FormFieldProps> = React.memo(
  ({ field, value, error, onChange, onBlur }) => {
    const handleChange = (newValue: any) => onChange(field.id, newValue);
    const handleBlur = () => onBlur(field.id);

    switch (field.type) {
      case 'text':
        return (
          <FormTextField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'textarea':
        return (
          <FormTextareaField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'radio':
        return (
          <FormRadioField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'checkbox':
        return (
          <FormCheckboxField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'select':
        return (
          <FormSelectField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'date':
        return (
          <FormDateField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'number':
        return (
          <FormNumberField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      case 'email':
        return (
          <FormEmailField
            field={field}
            value={value}
            error={error}
            onChange={handleChange}
            onBlur={handleBlur}
          />
        );

      default:
        return null;
    }
  },
  areFieldPropsEqual
);

export { FormFieldComponent, areFieldPropsEqual };
