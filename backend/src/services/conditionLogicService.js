const { Form, FormField, FormVersion } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const OPERATORS = {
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
};

const evaluateSingleCondition = (condition, data) => {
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
      return fieldValue === undefined || fieldValue === null || fieldValue === '' || 
             (Array.isArray(fieldValue) && fieldValue.length === 0);
    
    case OPERATORS.IS_NOT_EMPTY:
      return fieldValue !== undefined && fieldValue !== null && fieldValue !== '' &&
             !(Array.isArray(fieldValue) && fieldValue.length === 0);
    
    default:
      return false;
  }
};

const evaluateConditionGroup = (group, data) => {
  if (!group || !group.conditions) return true;

  const { logic = 'and', conditions, groups } = group;
  const results = [];

  for (const condition of conditions || []) {
    results.push(evaluateSingleCondition(condition, data));
  }

  for (const subGroup of groups || []) {
    results.push(evaluateConditionGroup(subGroup, data));
  }

  if (results.length === 0) return true;

  if (logic === 'and') {
    return results.every(Boolean);
  } else {
    return results.some(Boolean);
  }
};

const evaluateConditions = (conditions, data) => {
  if (!conditions || (Array.isArray(conditions) && conditions.length === 0)) {
    return true;
  }

  if (Array.isArray(conditions)) {
    return evaluateConditionGroup({ conditions, logic: 'and' }, data);
  }

  if (conditions.conditions || conditions.groups) {
    return evaluateConditionGroup(conditions, data);
  }

  return true;
};

const getVisibleFields = (fields, data) => {
  return fields.filter((field) => {
    const conditions = field.config?.conditions;
    if (!conditions) return true;

    const shouldShow = evaluateConditions(conditions, data);
    return shouldShow;
  });
};

const getFilteredOptions = (field, parentField, parentValue, allFields) => {
  if (!field.config?.optionFilters || !parentField) {
    return field.config?.options || [];
  }

  const filter = field.config.optionFilters.find(
    (f) => f.parentFieldId === parentField
  );

  if (!filter) {
    return field.config?.options || [];
  }

  const options = field.config?.options || [];

  if (filter.type === 'dependency') {
    return options.filter((option) => {
      if (Array.isArray(parentValue)) {
        return option.dependencies?.some((d) => parentValue.includes(d));
      }
      return option.dependency === parentValue || option.dependencies?.includes(parentValue);
    });
  }

  return options;
};

const validateSectionNavigation = (sections, currentSectionIndex, data, fields) => {
  const sectionsArray = sections || [];
  if (currentSectionIndex < 0 || currentSectionIndex >= sectionsArray.length) {
    return { isValid: false, message: 'Invalid section index' };
  }

  const currentSection = sectionsArray[currentSectionIndex];
  const sectionFields = fields.filter((f) => f.config?.sectionId === currentSection.id);

  for (const field of sectionFields) {
    if (!field.config?.required) continue;

    const isVisible = field.config?.conditions 
      ? evaluateConditions(field.config.conditions, data) 
      : true;

    if (!isVisible) continue;

    const value = data[field.fieldId];
    if (value === undefined || value === null || value === '' ||
        (Array.isArray(value) && value.length === 0)) {
      return {
        isValid: false,
        message: `${field.config?.label || field.fieldId} is required`,
        fieldId: field.fieldId,
      };
    }
  }

  return { isValid: true };
};

const getNextSection = (sections, currentSectionIndex, data) => {
  const sectionsArray = sections || [];
  if (currentSectionIndex >= sectionsArray.length - 1) {
    return { sectionIndex: null, isLast: true };
  }

  let nextIndex = currentSectionIndex + 1;
  const currentSection = sectionsArray[currentSectionIndex];

  if (currentSection.jumpRules) {
    for (const rule of currentSection.jumpRules) {
      if (evaluateConditions(rule.conditions, data)) {
        const targetIndex = sectionsArray.findIndex((s) => s.id === rule.targetSectionId);
        if (targetIndex !== -1) {
          return {
            sectionIndex: targetIndex,
            jumped: true,
            isLast: targetIndex === sectionsArray.length - 1,
          };
        }
      }
    }
  }

  return {
    sectionIndex: nextIndex,
    isLast: nextIndex === sectionsArray.length - 1,
  };
};

const getPreviousSection = (sections, currentSectionIndex) => {
  const sectionsArray = sections || [];
  if (currentSectionIndex <= 0) {
    return { sectionIndex: null, isFirst: true };
  }
  return {
    sectionIndex: currentSectionIndex - 1,
    isFirst: currentSectionIndex - 1 === 0,
  };
};

const getSectionsProgress = (sections, currentSectionIndex) => {
  const sectionsArray = sections || [];
  const total = sectionsArray.length;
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

const processFormSections = (form, fields) => {
  const sections = form.sections || [];
  const fieldsBySection = {};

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
    sections: sections.map((section) => ({
      ...section,
      fields: fieldsBySection[section.id] || [],
    })),
    unsectionedFields,
  };
};

module.exports = {
  OPERATORS,
  evaluateSingleCondition,
  evaluateConditionGroup,
  evaluateConditions,
  getVisibleFields,
  getFilteredOptions,
  validateSectionNavigation,
  getNextSection,
  getPreviousSection,
  getSectionsProgress,
  processFormSections,
};
