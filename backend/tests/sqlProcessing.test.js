import { describe, test, expect, beforeEach } from 'vitest';
import { processSqlVariables, isSqlSafe } from '../src/services/dataSourceService';

describe('SQL Processing', () => {
  test('processSqlVariables should replace simple variables', () => {
    const sql = 'SELECT * FROM orders WHERE created_at >= {{startDate}}';
    const variables = { startDate: '2024-01-01' };
    
    const result = processSqlVariables(sql, variables);
    
    expect(result).toContain("'2024-01-01'");
  });

  test('processSqlVariables should replace array variables', () => {
    const sql = 'SELECT * FROM users WHERE id IN ({{userIds}})';
    const variables = { userIds: [1, 2, 3] };
    
    const result = processSqlVariables(sql, variables);
    
    expect(result).toContain("'1', '2', '3'");
  });

  test('processSqlVariables should escape single quotes', () => {
    const sql = "SELECT * FROM products WHERE name = {{name}}";
    const variables = { name: "John's Product" };
    
    const result = processSqlVariables(sql, variables);
    
    expect(result).toContain("'John''s Product'");
  });

  test('isSqlSafe should allow SELECT queries', () => {
    expect(isSqlSafe('SELECT * FROM users')).toBe(true);
    expect(isSqlSafe('select count(*) from orders')).toBe(true);
  });

  test('isSqlSafe should reject dangerous queries', () => {
    expect(isSqlSafe('DROP TABLE users')).toBe(false);
    expect(isSqlSafe('DELETE FROM orders')).toBe(false);
    expect(isSqlSafe('TRUNCATE TABLE users')).toBe(false);
    expect(isSqlSafe('INSERT INTO users VALUES (1)')).toBe(false);
    expect(isSqlSafe('UPDATE users SET name = \'test\'')).toBe(false);
  });
});
