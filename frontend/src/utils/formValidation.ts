import type { FormField, FormFieldConfig } from '../types';

const validateField = (
  field: FormField,
  value: any,
  fileInputs: Record<string, File | File[]> = {}
): string[] => {
  const { type, config } = field;
  const fieldErrors: string[] = [];

  if (config?.required) {
    const isEmpty =
      value === undefined ||
      value === null ||
      value === '' ||
      (Array.isArray(value) && value.length === 0);

    if (isEmpty) {
      if (type === 'file') {
        const files = fileInputs[field.id];
        if (!files || (Array.isArray(files) && files.length === 0)) {
          fieldErrors.push(`${config.label} 是必填项`);
          return fieldErrors;
        }
      } else {
        fieldErrors.push(`${config.label} 是必填项`);
        return fieldErrors;
      }
    }
  }

  if (value === undefined || value === null || value === '') {
    return fieldErrors;
  }

  switch (type) {
    case 'text':
    case 'textarea':
      if (typeof value !== 'string') {
        fieldErrors.push(`${config?.label} 必须是字符串`);
      } else {
        if (config?.minLength && value.length < config.minLength) {
          fieldErrors.push(`${config.label} 至少需要 ${config.minLength} 个字符`);
        }
        if (config?.maxLength && value.length > config.maxLength) {
          fieldErrors.push(`${config.label} 最多 ${config.maxLength} 个字符`);
        }
        if (config?.pattern && !new RegExp(config.pattern).test(value)) {
          fieldErrors.push(config.patternMessage || `${config.label} 格式不正确`);
        }
      }
      break;

    case 'email':
      if (typeof value !== 'string') {
        fieldErrors.push(`${config?.label} 必须是字符串`);
      } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) {
          fieldErrors.push(`${config?.label} 必须是有效的邮箱地址`);
        }
      }
      break;

    case 'number':
      const numValue = Number(value);
      if (isNaN(numValue)) {
        fieldErrors.push(`${config?.label} 必须是有效的数字`);
      } else {
        if (config?.min !== undefined && config?.min !== null && numValue < config.min) {
          fieldErrors.push(`${config.label} 必须大于等于 ${config.min}`);
        }
        if (config?.max !== undefined && config?.max !== null && numValue > config.max) {
          fieldErrors.push(`${config.label} 必须小于等于 ${config.max}`);
        }
      }
      break;

    case 'date':
      const dateValue = new Date(value);
      if (isNaN(dateValue.getTime())) {
        fieldErrors.push(`${config?.label} 必须是有效的日期`);
      }
      break;
  }

  return fieldErrors;
};

const validateSingleField = (
  field: FormField,
  value: any,
  fileInputs: Record<string, File | File[]> = {}
): string[] => {
  return validateField(field, value, fileInputs);
};

const validateAllFields = (
  fields: FormField[],
  values: Record<string, any>,
  visibleFields: Set<string>,
  fileInputs: Record<string, File | File[]> = {}
): Record<string, string[]> => {
  const errors: Record<string, string[]> = {};

  for (const field of fields) {
    if (!visibleFields.has(field.id)) {
      continue;
    }

    const value = values[field.id];
    const fieldErrors = validateField(field, value, fileInputs);

    if (fieldErrors.length > 0) {
      errors[field.id] = fieldErrors;
    }
  }

  return errors;
};

const hasErrors = (errors: Record<string, string[]>): boolean => {
  return Object.keys(errors).length > 0;
};

export { validateField, validateSingleField, validateAllFields, hasErrors };
