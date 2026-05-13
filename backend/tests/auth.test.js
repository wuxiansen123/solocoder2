const { validateEmail, validatePassword } = require('../src/services/authService');

describe('Auth Service - Validation', () => {
  describe('Email Validation', () => {
    it('should return true for valid email', () => {
      expect(validateEmail('test@example.com')).toBe(true);
      expect(validateEmail('user.name+tag@domain.co.uk')).toBe(true);
    });

    it('should return false for invalid email', () => {
      expect(validateEmail('invalid-email')).toBe(false);
      expect(validateEmail('@example.com')).toBe(false);
      expect(validateEmail('test@')).toBe(false);
      expect(validateEmail('')).toBe(false);
    });
  });

  describe('Password Validation', () => {
    it('should return null for valid password', () => {
      expect(validatePassword('Password123')).toBeNull();
      expect(validatePassword('StrongP@ss1')).toBeNull();
      expect(validatePassword('MySecretPass123')).toBeNull();
    });

    it('should return error for short password', () => {
      expect(validatePassword('Pass12')).toContain('at least 8');
    });

    it('should return error for password without lowercase', () => {
      expect(validatePassword('PASSWORD123')).toContain('lowercase');
    });

    it('should return error for password without uppercase', () => {
      expect(validatePassword('password123')).toContain('uppercase');
    });

    it('should return error for password without number', () => {
      expect(validatePassword('Password')).toContain('number');
    });
  });
});
