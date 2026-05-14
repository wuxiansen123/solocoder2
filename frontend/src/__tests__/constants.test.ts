import { describe, test, expect } from 'vitest';
import { REFRESH_INTERVAL_OPTIONS, CHART_TYPES } from '../src/types';

describe('Constants', () => {
  test('REFRESH_INTERVAL_OPTIONS should have correct values', () => {
    expect(REFRESH_INTERVAL_OPTIONS).toHaveLength(4);
    expect(REFRESH_INTERVAL_OPTIONS.map(opt => opt.value)).toEqual([10000, 30000, 60000, 300000]);
  });

  test('CHART_TYPES should have 7 types', () => {
    expect(CHART_TYPES).toHaveLength(7);
    const types = CHART_TYPES.map(c => c.type);
    expect(types).toContain('line');
    expect(types).toContain('bar');
    expect(types).toContain('pie');
    expect(types).toContain('area');
    expect(types).toContain('table');
    expect(types).toContain('metric');
    expect(types).toContain('trend');
  });
});
