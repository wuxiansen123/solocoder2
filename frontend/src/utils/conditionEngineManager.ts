import type { FormField } from '../types';

type ConditionEngineWorker = Worker & {
  postMessage: (message: {
    type: 'init' | 'evaluate' | 'reset' | 'getStats';
    fields?: FormField[];
    data?: Record<string, any>;
    changedFields?: string[];
  }) => void;
};

interface EvaluateResult {
  visibleFields: string[];
  hiddenFields: string[];
  evaluationTime: number;
  cacheStats?: {
    expressionCacheSize: number;
    evaluationCacheSize: number;
  };
}

class ConditionEngineWorkerManager {
  private worker: ConditionEngineWorker | null = null;
  private workerUrl: string | null = null;
  private isInitialized: boolean = false;
  private pendingEvaluations: Array<{
    resolve: (result: EvaluateResult) => void;
    reject: (error: string) => void;
  }> = [];

  private createWorker(): ConditionEngineWorker {
    if (this.workerUrl) {
      return new Worker(this.workerUrl, { type: 'module' }) as ConditionEngineWorker;
    }

    const workerBlob = new Blob([getWorkerCode()], { type: 'application/javascript' });
    this.workerUrl = URL.createObjectURL(workerBlob);
    return new Worker(this.workerUrl, { type: 'module' }) as ConditionEngineWorker;
  }

  private getWorker(): ConditionEngineWorker {
    if (!this.worker) {
      this.worker = this.createWorker();
      this.setupMessageHandler();
    }
    return this.worker;
  }

  private setupMessageHandler(): void {
    if (!this.worker) return;

    this.worker.onmessage = (event: MessageEvent) => {
      const { type, error, visibleFields, hiddenFields, evaluationTime, cacheStats } = event.data;

      if (type === 'error') {
        const pending = this.pendingEvaluations.shift();
        if (pending) {
          pending.reject(error);
        }
      } else if (type === 'init_complete') {
        this.isInitialized = true;
      } else if (type === 'evaluate_result') {
        const pending = this.pendingEvaluations.shift();
        if (pending) {
          pending.resolve({
            visibleFields: visibleFields!,
            hiddenFields: hiddenFields!,
            evaluationTime: evaluationTime!,
            cacheStats,
          });
        }
      } else if (type === 'reset_complete') {
        this.isInitialized = false;
      }
    };
  }

  async init(fields: FormField[]): Promise<void> {
    if (!fields || fields.length === 0) {
      return;
    }

    this.isInitialized = false;
    const worker = this.getWorker();

    return new Promise((resolve, reject) => {
      worker.onmessage = (event: MessageEvent) => {
        if (event.data.type === 'init_complete') {
          this.isInitialized = true;
          resolve();
        } else if (event.data.type === 'error') {
          reject(event.data.error);
        }
      };

      worker.postMessage({
        type: 'init',
        fields,
      });
    });
  }

  async evaluate(
    data: Record<string, any>,
    changedFields: string[] = []
  ): Promise<EvaluateResult> {
    if (!this.isInitialized) {
      throw new Error('Condition engine not initialized. Call init() first.');
    }

    const worker = this.getWorker();

    return new Promise((resolve, reject) => {
      this.pendingEvaluations.push({ resolve, reject });

      worker.postMessage({
        type: 'evaluate',
        data,
        changedFields,
      });
    });
  }

  async reset(): Promise<void> {
    if (!this.worker) return;

    return new Promise((resolve) => {
      this.worker!.onmessage = (event: MessageEvent) => {
        if (event.data.type === 'reset_complete') {
          this.isInitialized = false;
          resolve();
        }
      };

      this.worker!.postMessage({
        type: 'reset',
      });
    });
  }

  terminate(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }

    if (this.workerUrl) {
      URL.revokeObjectURL(this.workerUrl);
      this.workerUrl = null;
    }

    this.isInitialized = false;
    this.pendingEvaluations = [];
  }

  isReady(): boolean {
    return this.isInitialized;
  }
}

function getWorkerCode(): string {
  return `
const MAX_RECURSION_DEPTH = 10;

class ConditionDepthError extends Error {
  constructor(message) {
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

const expressionCache = new Map();
const evaluationCache = new Map();
let dependencyGraph = {
  dependents: new Map(),
  dependencies: new Map(),
};
let fields = [];
let isGraphBuilt = false;

const hashConditionExpression = (condition) => {
  const { fieldId, operator, value, values } = condition;
  return \`field:\${fieldId};op:\${operator};val:\${JSON.stringify(value)};vals:\${JSON.stringify(values)}\`;
};

const hashConditionGroup = (group) => {
  const { logic = 'and', conditions = [], groups = [] } = group;
  const parts = [
    \`logic:\${logic}\`,
    conditions.map(hashConditionExpression).sort().join(','),
    groups.map(hashConditionGroup).sort().join(','),
  ];
  return \`group:\${parts.join('|')}\`;
};

const compileSingleCondition = (condition) => {
  const key = hashConditionExpression(condition);
  const cached = expressionCache.get(key);
  if (cached) return cached;

  const { fieldId, operator, value, values } = condition;
  let compiled;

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

const compileConditionGroup = (group, depth = 0) => {
  if (depth > MAX_RECURSION_DEPTH) {
    throw new ConditionDepthError(\`条件嵌套深度超过最大限制 (\${MAX_RECURSION_DEPTH})\`);
  }

  const key = hashConditionGroup(group);
  const cached = expressionCache.get(key);
  if (cached) return cached;

  const { logic = 'and', conditions = [], groups = [] } = group;
  const compiledConditions = conditions.map(compileSingleCondition);
  const compiledGroups = groups.map((g) => compileConditionGroup(g, depth + 1));
  const allCompiled = [...compiledConditions, ...compiledGroups];

  if (allCompiled.length === 0) {
    const compiled = () => true;
    expressionCache.set(key, compiled);
    return compiled;
  }

  const compiled =
    logic === 'and'
      ? (data) => allCompiled.every((fn) => fn(data))
      : (data) => allCompiled.some((fn) => fn(data));

  expressionCache.set(key, compiled);
  return compiled;
};

const evaluateConditionsOptimized = (conditions, data) => {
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

const extractDependenciesFromSingle = (condition, deps) => {
  if (condition.fieldId) {
    deps.add(condition.fieldId);
  }
};

const extractDependencies = (group, deps) => {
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

const getFieldDependencies = (field) => {
  const conditions = field.config?.conditions;
  if (!conditions) return [];

  const deps = new Set();

  if (Array.isArray(conditions)) {
    for (const cond of conditions) {
      extractDependenciesFromSingle(cond, deps);
    }
  } else if (conditions.conditions || conditions.groups) {
    extractDependencies(conditions, deps);
  }

  return Array.from(deps);
};

const buildDependencyGraph = (formFields) => {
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
      dependencyGraph.dependents.get(dep).add(field.id);
    }
  }

  isGraphBuilt = true;
};

const getAffectedFields = (changedFieldIds) => {
  const affected = new Set();
  const queue = [...changedFieldIds];
  const visited = new Set();

  while (queue.length > 0) {
    const fieldId = queue.shift();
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

const evaluateFieldVisibility = (field, data) => {
  const cacheKey = field.id;
  const conditions = field.config?.conditions;

  if (!conditions) {
    return true;
  }

  if (evaluationCache.has(cacheKey)) {
    return evaluationCache.get(cacheKey);
  }

  const result = evaluateConditionsOptimized(conditions, data);
  evaluationCache.set(cacheKey, result);
  return result;
};

self.onmessage = (event) => {
  const { type, fields: formFields, data, changedFields } = event.data;

  try {
    switch (type) {
      case 'init':
        if (formFields) {
          buildDependencyGraph(formFields);
          self.postMessage({
            type: 'init_complete',
            fieldCount: formFields.length,
          });
        }
        break;

      case 'evaluate':
        if (!isGraphBuilt) {
          self.postMessage({
            type: 'error',
            error: 'Dependency graph not built. Call init first.',
          });
          return;
        }

        const startTime = performance.now();
        const changedFieldIds = changedFields || [];

        let fieldsToEvaluate;
        if (changedFieldIds.length === 0) {
          fieldsToEvaluate = fields.map((f) => f.id);
        } else {
          fieldsToEvaluate = getAffectedFields(changedFieldIds);
          for (const fieldId of fieldsToEvaluate) {
            evaluationCache.delete(fieldId);
          }
        }

        const visibleFields = [];
        const hiddenFields = [];

        for (const field of fields) {
          const isVisible = evaluateFieldVisibility(field, data);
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
        });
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
        });
        break;
    }
  } catch (error) {
    self.postMessage({
      type: 'error',
      error: error.message,
    });
  }
};
`;
}

export { ConditionEngineWorkerManager, type EvaluateResult };
