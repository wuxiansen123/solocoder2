import type { ConditionConfig, SingleCondition } from '../types';

const MAX_RECURSION_DEPTH = 10;

class ConditionDepthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConditionDepthError';
  }
}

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
  [OPERATORS.ENDS_WITH]: '以...开头',
  [OPERATORS.IS_EMPTY]: '为空',
  [OPERATORS.IS_NOT_EMPTY]: '不为空',
};

const expressionCache = new Map<string, Function>();
const cacheHits = { value: 0 };
const cacheMisses = { value: 0 };

const hashConditionExpression = (condition: SingleCondition): string => {
  const { fieldId, operator, value, values } = condition;
  return `field:${fieldId};op:${operator};val:${JSON.stringify(value)};vals:${JSON.stringify(values)}`;
};

const hashConditionGroup = (group: ConditionConfig): string => {
  const { logic = 'and', conditions = [], groups = [] } = group;
  const parts = [
    `logic:${logic}`,
    conditions.map(hashConditionExpression).sort().join(','),
    groups.map(hashConditionGroup).sort().join(','),
  ];
  return `group:${parts.join('|')}`;
};

const compileSingleCondition = (condition: SingleCondition): (data: Record<string, any>) => boolean => {
  const key = hashConditionExpression(condition);
  const cached = expressionCache.get(key);
  if (cached) {
    cacheHits.value++;
    return cached as (data: Record<string, any>) => boolean;
  }

  cacheMisses.value++;

  const { fieldId, operator, value, values } = condition;

  let compiled: (data: Record<string, any>) => boolean;

  switch (operator) {
    case OPERATORS.EQUALS:
      compiled = (data) => data[fieldId] == value;
      break;

    case OPERATORS.NOT_EQUALS:
      compiled = (data) => data[fieldId] != value;
      break;

    case OPERATORS.IN:
      const inValues = Array.isArray(values) ? values : [];
      compiled = (data) => inValues.includes(data[fieldId]);
      break;

    case OPERATORS.NOT_IN:
      const notInValues = Array.isArray(values) ? values : [];
      compiled = (data) => !notInValues.includes(data[fieldId]);
      break;

    case OPERATORS.GREATER_THAN:
      compiled = (data) => Number(data[fieldId]) > Number(value);
      break;

    case OPERATORS.LESS_THAN:
      compiled = (data) => Number(data[fieldId]) < Number(value);
      break;

    case OPERATORS.BETWEEN:
      const [min, max] = values || [];
      const minVal = Number(min);
      const maxVal = Number(max);
      compiled = (data) => {
        const num = Number(data[fieldId]);
        return num >= minVal && num <= maxVal;
      };
      break;

    case OPERATORS.CONTAINS:
      const containsStr = String(value);
      compiled = (data) => typeof data[fieldId] === 'string' && data[fieldId].includes(containsStr);
      break;

    case OPERATORS.STARTS_WITH:
      const startsStr = String(value);
      compiled = (data) => typeof data[fieldId] === 'string' && data[fieldId].startsWith(startsStr);
      break;

    case OPERATORS.ENDS_WITH:
      const endsStr = String(value);
      compiled = (data) => typeof data[fieldId] === 'string' && data[fieldId].endsWith(endsStr);
      break;

    case OPERATORS.IS_EMPTY:
      compiled = (data) => {
        const val = data[fieldId];
        return val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0;
      };
      break;

    case OPERATORS.IS_NOT_EMPTY:
      compiled = (data) => {
        const val = data[fieldId];
        return val !== undefined && val !== null && val !== '' && !(Array.isArray(val) && val.length === 0);
      };
      break;

    default:
      compiled = () => false;
  }

  expressionCache.set(key, compiled);
  return compiled;
};

const compileConditionGroup = (
  group: ConditionConfig,
  depth: number = 0
): ((data: Record<string, any>) => boolean) => {
  if (depth > MAX_RECURSION_DEPTH) {
    throw new ConditionDepthError(`条件嵌套深度超过最大限制 (${MAX_RECURSION_DEPTH})`);
  }

  const key = hashConditionGroup(group);
  const cached = expressionCache.get(key);
  if (cached) {
    cacheHits.value++;
    return cached as (data: Record<string, any>) => boolean;
  }

  cacheMisses.value++;

  const { logic = 'and', conditions = [], groups = [] } = group;

  const compiledConditions = conditions.map(compileSingleCondition);
  const compiledGroups = groups.map((g) => compileConditionGroup(g, depth + 1));

  const allCompiled = [...compiledConditions, ...compiledGroups];

  if (allCompiled.length === 0) {
    const compiled = () => true;
    expressionCache.set(key, compiled);
    return compiled;
  }

  const compiled: (data: Record<string, any>) => boolean =
    logic === 'and'
      ? (data) => allCompiled.every((fn) => fn(data)
      : (data) => allCompiled.some((fn) => fn(data));

  expressionCache.set(key, compiled);
  return compiled;
};

export const getCacheStats = () => ({
  hits: cacheHits.value,
  misses: cacheMisses.value,
  size: expressionCache.size,
  hitRate: cacheMisses.value === 0 ? 0 : (cacheHits.value / (cacheHits.value + cacheMisses.value)) * 100,
});

export const clearCache = () => {
  expressionCache.clear();
  cacheHits.value = 0;
  cacheMisses.value = 0;
};

export const evaluateSingleConditionOptimized = (condition: SingleCondition, data: Record<string, any>): boolean => {
  return compileSingleCondition(condition)(data);
};

export const evaluateConditionGroupOptimized = (
  group: ConditionConfig,
  data: Record<string, any>
): boolean => {
  try {
    return compileConditionGroup(group)(data);
  } catch (error) {
    if (error instanceof ConditionDepthError) {
      console.warn('[ConditionEngine] 条件深度超限警告:', error.message);
      return false;
    }
    throw error;
  }
};

export const evaluateConditionsOptimized = (
  conditions: ConditionConfig | SingleCondition[] | undefined,
  data: Record<string, any>
): boolean => {
  if (!conditions) return true;

  if (Array.isArray(conditions)) {
    return evaluateConditionGroupOptimized({ conditions, logic: 'and' }, data);
  }

  if (conditions.conditions || conditions.groups) {
    return evaluateConditionGroupOptimized(conditions, data);
  }

  return true;
};

export { ConditionDepthError, MAX_RECURSION_DEPTH };
