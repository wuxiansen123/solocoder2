import type { ConditionConfig, SingleCondition, FormField } from '../types';
import { evaluateConditionsOptimized, getCacheStats, clearCache } from './conditionLogicEngine';

interface DependencyGraph {
  dependents: Map<string, Set<string>>;
  dependencies: Map<string, Set<string>>;
}

interface EvaluationResult {
  visibleFields: string[];
  hiddenFields: string[];
  evaluationTime: number;
  cacheStats: ReturnType<typeof getCacheStats>;
}

class ConditionEngine {
  private dependencyGraph: DependencyGraph;
  private evaluationCache: Map<string, boolean>;
  private fields: FormField[];
  private lastData: Record<string, any>;
  private isGraphBuilt: boolean;

  constructor() {
    this.dependencyGraph = {
      dependents: new Map(),
      dependencies: new Map(),
    };
    this.evaluationCache = new Map();
    this.fields = [];
    this.lastData = {};
    this.isGraphBuilt = false;
  }

  private extractDependenciesFromSingle(condition: SingleCondition, deps: Set<string>): void {
    if (condition.fieldId) {
      deps.add(condition.fieldId);
    }
  }

  private extractDependencies(group: ConditionConfig, deps: Set<string>): void {
    if (group.conditions) {
      for (const cond of group.conditions) {
        this.extractDependenciesFromSingle(cond, deps);
      }
    }
    if (group.groups) {
      for (const subGroup of group.groups) {
        this.extractDependencies(subGroup, deps);
      }
    }
  }

  private getFieldDependencies(field: FormField): string[] {
    const conditions = field.config?.conditions;
    if (!conditions) return [];

    const deps = new Set<string>();

    if (Array.isArray(conditions)) {
      for (const cond of conditions) {
        this.extractDependenciesFromSingle(cond, deps);
      }
    } else if (conditions.conditions || conditions.groups) {
      this.extractDependencies(conditions, deps);
    }

    return Array.from(deps);
  }

  buildDependencyGraph(fields: FormField[]): void {
    this.fields = fields;
    this.dependencyGraph = {
      dependents: new Map(),
      dependencies: new Map(),
    };
    this.evaluationCache.clear();

    for (const field of fields) {
      const deps = this.getFieldDependencies(field);
      this.dependencyGraph.dependencies.set(field.id, new Set(deps));

      for (const dep of deps) {
        if (!this.dependencyGraph.dependents.has(dep)) {
          this.dependencyGraph.dependents.set(dep, new Set());
        }
        this.dependencyGraph.dependents.get(dep)!.add(field.id);
      }
    }

    this.isGraphBuilt = true;
  }

  private getAffectedFields(changedFieldIds: string[]): string[] {
    const affected = new Set<string>();
    const queue = [...changedFieldIds];
    const visited = new Set<string>();

    while (queue.length > 0) {
      const fieldId = queue.shift()!;
      if (visited.has(fieldId)) continue;
      visited.add(fieldId);

      const dependents = this.dependencyGraph.dependents.get(fieldId) || new Set();
      for (const dep of dependents) {
        if (!visited.has(dep)) {
          affected.add(dep);
          queue.push(dep);
        }
      }
    }

    return Array.from(affected);
  }

  private evaluateFieldVisibility(field: FormField, data: Record<string, any>): boolean {
    const cacheKey = field.id;
    const conditions = field.config?.conditions;

    if (!conditions) {
      return true;
    }

    if (this.evaluationCache.has(cacheKey)) {
      return this.evaluationCache.get(cacheKey)!;
    }

    const result = evaluateConditionsOptimized(conditions, data);
    this.evaluationCache.set(cacheKey, result);
    return result;
  }

  evaluate(
    data: Record<string, any>,
    changedFieldIds: string[] = []
  ): EvaluationResult {
    const startTime = performance.now();

    if (!this.isGraphBuilt) {
      throw new Error('Dependency graph not built. Call buildDependencyGraph first.');
    }

    let fieldsToEvaluate: string[];

    if (changedFieldIds.length === 0) {
      fieldsToEvaluate = this.fields.map((f) => f.id);
    } else {
      fieldsToEvaluate = this.getAffectedFields(changedFieldIds);
      for (const fieldId of fieldsToEvaluate) {
        this.evaluationCache.delete(fieldId);
      }
    }

    const visibleFields: string[] = [];
    const hiddenFields: string[] = [];

    for (const field of this.fields) {
      const isVisible = this.evaluateFieldVisibility(field, data);
      if (isVisible) {
        visibleFields.push(field.id);
      } else {
        hiddenFields.push(field.id);
      }
    }

    this.lastData = { ...data };

    return {
      visibleFields,
      hiddenFields,
      evaluationTime: performance.now() - startTime,
      cacheStats: getCacheStats(),
    };
  }

  getDependents(fieldId: string): string[] {
    return Array.from(this.dependencyGraph.dependents.get(fieldId) || []);
  }

  getDependencies(fieldId: string): string[] {
    return Array.from(this.dependencyGraph.dependencies.get(fieldId) || []);
  }

  invalidateCache(): void {
    this.evaluationCache.clear();
  }

  reset(): void {
    this.dependencyGraph = {
      dependents: new Map(),
      dependencies: new Map(),
    };
    this.evaluationCache.clear();
    this.fields = [];
    this.lastData = {};
    this.isGraphBuilt = false;
    clearCache();
  }
}

export { ConditionEngine, type EvaluationResult };
