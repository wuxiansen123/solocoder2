import type { ConditionConfig, SingleCondition, FormField, FormSection, JumpRule } from '../types';

export const OPERATORS = {
  EQUALS: 'equals',
  NOT_EQUALS: 'not_equals',
  IN: 'in',
  NOT_IN: 'not_in',
  GREATER_THAN: 'greater_than',
  LESS_THAN: 'less_than',
  BETWEEN: 'between',
  CONTAINS: 'contains',
  STARTS_WITH: 'starts_with',
  ENDS_WITH: 'ends_with',
  IS_EMPTY: 'is_empty',
  IS_NOT_EMPTY: 'is_not_empty',
} as const;

export const OPERATOR_LABELS: Record<string, string> = {
  [OPERATORS.EQUALS]: '等于',
  [OPERATORS.NOT_EQUALS]: '不等于',
  [OPERATORS.IN]: '包含在',
  [OPERATORS.NOT_IN]: '不包含在',
  [OPERATORS.GREATER_THAN]: '大于',
  [OPERATORS.LESS_THAN]: '小于',
  [OPERATORS.BETWEEN]: '介于',
  [OPERATORS.CONTAINS]: '包含',
  [OPERATORS.STARTS_WITH]: '以...开头',
  [OPERATORS.ENDS_WITH]: '以...结尾',
  [OPERATORS.IS_EMPTY]: '为空',
  [OPERATORS.IS_NOT_EMPTY]: '不为空',
};

export const evaluateSingleCondition = (condition: SingleCondition, data: Record<string, any>): boolean => {
  const { fieldId, operator, value, values } = condition;
  const fieldValue = data[fieldId];

  switch (operator) {
    case OPERATORS.EQUALS:
      return fieldValue == value;

    case OPERATORS.NOT_EQUALS:
      return fieldValue != value;

    case OPERATORS.IN:
      return Array.isArray(values) && values.includes(fieldValue);

    case OPERATORS.NOT_IN:
      return Array.isArray(values) && !values.includes(fieldValue);

    case OPERATORS.GREATER_THAN:
      return Number(fieldValue) > Number(value);

    case OPERATORS.LESS_THAN:
      return Number(fieldValue) < Number(value);

    case OPERATORS.BETWEEN:
      const [min, max] = values || [];
      const numValue = Number(fieldValue);
      return numValue >= Number(min) && numValue <= Number(max);

    case OPERATORS.CONTAINS:
      return typeof fieldValue === 'string' && fieldValue.includes(String(value));

    case OPERATORS.STARTS_WITH:
      return typeof fieldValue === 'string' && fieldValue.startsWith(String(value));

    case OPERATORS.ENDS_WITH:
      return typeof fieldValue === 'string' && fieldValue.endsWith(String(value));

    case OPERATORS.IS_EMPTY:
      return (
        fieldValue === undefined ||
        fieldValue === null ||
        fieldValue === '' ||
        (Array.isArray(fieldValue) && fieldValue.length === 0)
      );

    case OPERATORS.IS_NOT_EMPTY:
      return (
        fieldValue !== undefined &&
        fieldValue !== null &&
        fieldValue !== '' &&
        !(Array.isArray(fieldValue) && fieldValue.length === 0)
      );

    default:
      return false;
  }
};

export const evaluateConditionGroup = (group: ConditionConfig, data: Record<string, any>): boolean => {
  if (!group || (!group.conditions?.length && !group.groups?.length)) {
    return true;
  }

  const { logic = 'and', conditions = [], groups = [] } = group;
  const results: boolean[] = [];

  for (const condition of conditions) {
    results.push(evaluateSingleCondition(condition, data));
  }

  for (const subGroup of groups) {
    results.push(evaluateConditionGroup(subGroup, data));
  }

  if (results.length === 0) return true;

  return logic === 'and' ? results.every(Boolean) : results.some(Boolean);
};

export const evaluateConditions = (
  conditions: ConditionConfig | SingleCondition[] | undefined,
  data: Record<string, any>
): boolean => {
  if (!conditions) return true;

  if (Array.isArray(conditions)) {
    return evaluateConditionGroup({ conditions, logic: 'and' }, data);
  }

  if (conditions.conditions || conditions.groups) {
    return evaluateConditionGroup(conditions, data);
  }

  return true;
};

export const getVisibleFields = (
  fields: FormField[],
  data: Record<string, any>
): FormField[] => {
  return fields.filter((field) => {
    const conditions = field.config?.conditions;
    if (!conditions) return true;
    return evaluateConditions(conditions, data);
  });
};

export const isFieldVisible = (field: FormField, data: Record<string, any>): boolean => {
  const conditions = field.config?.conditions;
  if (!conditions) return true;
  return evaluateConditions(conditions, data);
};

export const getFilteredOptions = (
  field: FormField,
  parentFieldId: string,
  parentValue: any,
  allFields: FormField[]
): Array<{ value: string; label: string }> => {
  const optionFilters = field.config?.optionFilters;
  if (!optionFilters || !parentFieldId) {
    return field.config?.options || [];
  }

  const filter = optionFilters.find((f) => f.parentFieldId === parentFieldId);
  if (!filter) {
    return field.config?.options || [];
  }

  const options = field.config?.options || [];

  if (filter.type === 'dependency') {
    return options.filter((option) => {
      if (Array.isArray(parentValue)) {
        return option.dependencies?.some((d: string) => parentValue.includes(d));
      }
      return option.dependency === parentValue || option.dependencies?.includes(parentValue);
    });
  }

  return options;
};

export const getSectionsProgress = (
  sections: FormSection[],
  currentSectionIndex: number
) => {
  const total = sections.length;
  const current = currentSectionIndex + 1;
  const progress = total > 0 ? (current / total) * 100 : 100;

  return {
    total,
    current,
    progress,
    isFirst: currentSectionIndex === 0,
    isLast: currentSectionIndex === total - 1,
  };
};

export const getNextSection = (
  sections: FormSection[],
  currentSectionIndex: number,
  data: Record<string, any>
) => {
  if (currentSectionIndex >= sections.length - 1) {
    return { sectionIndex: null, isLast: true };
  }

  const currentSection = sections[currentSectionIndex];

  if (currentSection.jumpRules?.length) {
    for (const rule of currentSection.jumpRules) {
      if (evaluateConditions(rule.conditions, data)) {
        const targetIndex = sections.findIndex((s) => s.id === rule.targetSectionId);
        if (targetIndex !== -1) {
          return {
            sectionIndex: targetIndex,
            jumped: true,
            isLast: targetIndex === sections.length - 1,
          };
        }
      }
    }
  }

  const nextIndex = currentSectionIndex + 1;
  return {
    sectionIndex: nextIndex,
    isLast: nextIndex === sections.length - 1,
  };
};

export const getPreviousSection = (
  sections: FormSection[],
  currentSectionIndex: number
) => {
  if (currentSectionIndex <= 0) {
    return { sectionIndex: null, isFirst: true };
  }
  return {
    sectionIndex: currentSectionIndex - 1,
    isFirst: currentSectionIndex - 1 === 0,
  };
};

export const processFormSections = (form: any, fields: FormField[]) => {
  const sections = form.sections || [];
  const fieldsBySection: Record<string, FormField[]> = {};

  for (const field of fields) {
    const sectionId = field.config?.sectionId;
    if (!sectionId) continue;
    if (!fieldsBySection[sectionId]) {
      fieldsBySection[sectionId] = [];
    }
    fieldsBySection[sectionId].push(field);
  }

  const unsectionedFields = fields.filter((f) => !f.config?.sectionId);

  return {
    sections: sections.map((section: FormSection) => ({
      ...section,
      fields: fieldsBySection[section.id] || [],
    })),
    unsectionedFields,
  };
};

export const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

export const getFileIcon = (mimeType: string): string => {
  if (mimeType.startsWith('image/')) return '🖼️';
  if (mimeType === 'application/pdf') return '📄';
  if (mimeType.startsWith('video/')) return '🎥';
  if (mimeType.startsWith('audio/')) return '🎵';
  if (mimeType.includes('excel') || mimeType.includes('spreadsheet')) return '📊';
  if (mimeType.includes('word') || mimeType.includes('document')) return '📝';
  return '📁';
};

export const isImageFile = (mimeType: string): boolean => {
  return mimeType.startsWith('image/');
};

export const isPdfFile = (mimeType: string): boolean => {
  return mimeType === 'application/pdf';
};

export const validateFile = (
  file: File,
  maxSize: number = 10 * 1024 * 1024,
  allowedTypes: string[] = ['image/jpeg', 'image/png', 'application/pdf']
): { valid: boolean; error?: string } => {
  if (file.size > maxSize) {
    return {
      valid: false,
      error: `文件大小超过限制 (${formatFileSize(maxSize)})`,
    };
  }

  if (allowedTypes.length > 0 && !allowedTypes.some((type) => file.type === type)) {
    return {
      valid: false,
      error: '不支持的文件类型',
    };
  }

  return { valid: true };
};
