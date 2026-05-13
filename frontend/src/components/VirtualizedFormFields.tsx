import React, { useState, useEffect, useRef, useCallback } from 'react';
import type { FormField } from '../types';
import { FormFieldComponent } from './FormFieldComponent';

interface VirtualizedFormFieldsProps {
  fields: FormField[];
  visibleFields: Set<string>;
  formValues: Record<string, any>;
  formErrors: Record<string, string[]>;
  onFieldChange: (fieldId: string, value: any) => void;
  onFieldBlur: (fieldId: string) => void;
  itemHeight?: number;
  overscan?: number;
}

const VirtualizedFormFields: React.FC<VirtualizedFormFieldsProps> = ({
  fields,
  visibleFields,
  formValues,
  formErrors,
  onFieldChange,
  onFieldBlur,
  itemHeight = 80,
  overscan = 5,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(0);

  const visibleFieldsList = fields.filter((field) => visibleFields.has(field.id));
  const totalItems = visibleFieldsList.length;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const updateSize = () => {
      setContainerHeight(container.clientHeight);
    };

    updateSize();
    window.addEventListener('resize', updateSize);

    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const handleScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop(e.currentTarget.scrollTop);
  }, []);

  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const endIndex = Math.min(
    totalItems,
    Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
  );

  const visibleItems = visibleFieldsList.slice(startIndex, endIndex);
  const totalHeight = totalItems * itemHeight;
  const offsetY = startIndex * itemHeight;

  if (totalItems <= 30) {
    return (
      <div className="space-y-4">
        {visibleFieldsList.map((field) => (
          <FormFieldItem
            key={field.id}
            field={field}
            value={formValues[field.id]}
            error={formErrors[field.id]}
            onChange={onFieldChange}
            onBlur={onFieldBlur}
          />
        ))}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      onScroll={handleScroll}
      className="overflow-auto"
      style={{ height: '100%' }}
    >
      <div style={{ height: totalHeight, position: 'relative' }}>
        <div style={{ transform: `translateY(${offsetY}px)` }}>
          {visibleItems.map((field) => (
            <div
              key={field.id}
              style={{ height: itemHeight }}
              className="overflow-hidden"
            >
              <FormFieldItem
                field={field}
                value={formValues[field.id]}
                error={formErrors[field.id]}
                onChange={onFieldChange}
                onBlur={onFieldBlur}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const FormFieldItem: React.FC<{
  field: FormField;
  value: any;
  error?: string[];
  onChange: (fieldId: string, value: any) => void;
  onBlur: (fieldId: string) => void;
}> = React.memo(({ field, value, error, onChange, onBlur }) => {
  const config = field.config;
  const hasError = error && error.length > 0;

  return (
    <div className="mb-4">
      <label
        htmlFor={field.id}
        className="block text-sm font-medium text-gray-700 mb-1"
      >
        {config?.label}
        {config?.required && <span className="text-red-500 ml-1">*</span>}
      </label>

      <FormFieldComponent
        field={field}
        value={value}
        error={error}
        onChange={onChange}
        onBlur={onBlur}
      />

      {hasError && (
        <div className="mt-1">
          {error!.map((err, idx) => (
            <p key={idx} className="text-sm text-red-600">
              {err}
            </p>
          ))}
        </div>
      )}

      {config?.helpText && !hasError && (
        <p className="mt-1 text-sm text-gray-500">{config.helpText}</p>
      )}
    </div>
  );
});

export { VirtualizedFormFields };
