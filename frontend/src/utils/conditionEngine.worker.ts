/// <reference lib="webworker" />

import type { ConditionConfig, SingleCondition, FormField } from '../types';

const MAX_RECURSION_DEPTH = 10;

class ConditionDepthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConditionDepthError';
  }
}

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

const expressionCache = new Map<string, Function>();
const evaluationCache = new Map<string, boolean>();
let dependencyGraph: {
  dependents: Map<string, Set<string>>;
  dependencies: Map<string, Set<string>>;
} = {
  dependents: new Map(),
  dependencies: new Map(),
};
let fields: FormField[] = [];
let isGraphBuilt = false;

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
    return cached as (data: Record<string, any>) => boolean;
  }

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
        return val === undefined || val === null || val === '' || (Array.isArray(val) && val.length === 0);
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
    return cached as (data: Record<string, any>) => boolean;
  }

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
      ? (data) => allCompiled.every((fn) => fn(data))
      : (data) => allCompiled.some((fn) => fn(data));

  expressionCache.set(key, compiled);
  return compiled;
};

const evaluateConditionsOptimized = (
  conditions: ConditionConfig | SingleCondition[] | undefined,
  data: Record<string, any>
): boolean => {
  if (!conditions) return true;

  if (Array.isArray(conditions)) {
    try {
      return compileConditionGroup({ conditions, logic: 'and' })(data);
    } catch (error) {
      if (error instanceof ConditionDepthError) {
        console.warn('[ConditionWorker] 条件深度超限警告:', error.message);
        return false;
      }
      throw error;
    }
  }

  if (conditions.conditions || conditions.groups) {
    try {
      return compileConditionGroup(conditions)(data);
    } catch (error) {
      if (error instanceof ConditionDepthError) {
        console.warn('[ConditionWorker] 条件深度超限警告:', error.message);
        return false;
      }
      throw error;
    }
  }

  return true;
};

const extractDependenciesFromSingle = (condition: SingleCondition, deps: Set<string>): void => {
  if (condition.fieldId) {
    deps.add(condition.fieldId);
  }
};

const extractDependencies = (group: ConditionConfig, deps: Set<string>): void => {
  if (group.conditions) {
    for (const cond of group.conditions) {
      extractDependenciesFromSingle(cond, deps);
    }
  }
  if (group.groups) {
    for (const subGroup of group.groups) {
      extractDependencies(subGroup, deps);
    }
  }
};

const getFieldDependencies = (field: FormField): string[] => {
  const conditions = field.config?.conditions;
  if (!conditions) return [];

  const deps = new Set<string>();

  if (Array.isArray(conditions)) {
    for (const cond of conditions) {
      extractDependenciesFromSingle(cond, deps);
    }
  } else if (conditions.conditions || conditions.groups) {
    extractDependencies(conditions, deps);
  }

  return Array.from(deps);
};

const buildDependencyGraph = (formFields: FormField[]): void => {
  fields = formFields;
  dependencyGraph = {
    dependents: new Map(),
    dependencies: new Map(),
  };
  evaluationCache.clear();

  for (const field of fields) {
    const deps = getFieldDependencies(field);
    dependencyGraph.dependencies.set(field.id, new Set(deps));

    for (const dep of deps) {
      if (!dependencyGraph.dependents.has(dep)) {
        dependencyGraph.dependents.set(dep, new Set());
      }
      dependencyGraph.dependents.get(dep)!.add(field.id);
    }
  }

  isGraphBuilt = true;
};

const getAffectedFields = (changedFieldIds: string[]): string[] => {
  const affected = new Set<string>();
  const queue = [...changedFieldIds];
  const visited = new Set<string>();

  while (queue.length > 0) {
    const fieldId = queue.shift()!;
    if (visited.has(fieldId)) continue;
    visited.add(fieldId);

    const dependents = dependencyGraph.dependents.get(fieldId) || new Set();
    for (const dep of dependents) {
      if (!visited.has(dep)) {
        affected.add(dep);
        queue.push(dep);
      }
    }
  }

  return Array.from(affected);
};

const evaluateFieldVisibility = (field: FormField, data: Record<string, any>): boolean => {
  const cacheKey = field.id;
  const conditions = field.config?.conditions;

  if (!conditions) {
    return true;
  }

  if (evaluationCache.has(cacheKey)) {
    return evaluationCache.get(cacheKey)!;
  }

  const result = evaluateConditionsOptimized(conditions, data);
  evaluationCache.set(cacheKey, result);
  return result;
};

interface WorkerMessage {
  type: 'init' | 'evaluate' | 'reset' | 'getStats';
  fields?: FormField[];
  data?: Record<string, any>;
  changedFields?: string[];
}

interface WorkerResponse {
  type: 'init_complete' | 'evaluate_result' | 'reset_complete' | 'stats';
  visibleFields?: string[];
  hiddenFields?: string[];
  evaluationTime?: number;
  cacheStats?: {
    expressionCacheSize: number;
    evaluationCacheSize: number;
  };
  error?: string;
}

self.onmessage = (event: MessageEvent<WorkerMessage>) => {
  const { type, fields: formFields, data, changedFields } = event.data;

  try {
    switch (type) {
      case 'init':
        if (formFields) {
          buildDependencyGraph(formFields);
          self.postMessage({
            type: 'init_complete',
            fieldCount: formFields.length,
          } as WorkerResponse);
        }
        break;

      case 'evaluate':
        if (!isGraphBuilt) {
          self.postMessage({
            type: 'error',
            error: 'Dependency graph not built. Call init first.',
          } as WorkerResponse);
          return;
        }

        const startTime = performance.now();
        const changedFieldIds = changedFields || [];

        let fieldsToEvaluate: string[];
        if (changedFieldIds.length === 0) {
          fieldsToEvaluate = fields.map((f) => f.id);
        } else {
          fieldsToEvaluate = getAffectedFields(changedFieldIds);
          for (const fieldId of fieldsToEvaluate) {
            evaluationCache.delete(fieldId);
          }
        }

        const visibleFields: string[] = [];
        const hiddenFields: string[] = [];

        for (const field of fields) {
          const isVisible = evaluateFieldVisibility(field, data!);
          if (isVisible) {
            visibleFields.push(field.id);
          } else {
            hiddenFields.push(field.id);
          }
        }

        self.postMessage({
          type: 'evaluate_result',
          visibleFields,
          hiddenFields,
          evaluationTime: performance.now() - startTime,
          cacheStats: {
            expressionCacheSize: expressionCache.size,
            evaluationCacheSize: evaluationCache.size,
          },
        } as WorkerResponse);
        break;

      case 'reset':
        dependencyGraph = {
          dependents: new Map(),
          dependencies: new Map(),
        };
        expressionCache.clear();
        evaluationCache.clear();
        fields = [];
        isGraphBuilt = false;

        self.postMessage({
          type: 'reset_complete',
        } as WorkerResponse);
        break;

      case 'getStats':
        self.postMessage({
          type: 'stats',
          cacheStats: {
            expressionCacheSize: expressionCache.size,
            evaluationCacheSize: evaluationCache.size,
          },
        } as WorkerResponse);
        break;
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      error: (error as Error).message,
    } as WorkerResponse);
  }
};
