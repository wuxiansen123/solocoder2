const { validateFieldValue, validateSubmission } = require('../src/services/submissionService');

describe('Submission Service - Validation', () => {
  describe('Field Level Validation', () => {
    it('should return error for required empty field', () => {
      const field = {
        type: 'text',
        config: { label: 'Name', required: true },
      };
      const errors = validateFieldValue(field, '');
      expect(errors.length).toBeGreaterThan(0);
      expect(errors[0]).toContain('required');
    });

    it('should return no error for optional empty field', () => {
      const field = {
        type: 'text',
        config: { label: 'Name', required: false },
      };
      const errors = validateFieldValue(field, '');
      expect(errors.length).toBe(0);
    });

    it('should validate email format', () => {
      const field = {
        type: 'email',
        config: { label: 'Email', required: true },
      };
      expect(validateFieldValue(field, 'invalid-email').length).toBeGreaterThan(0);
      expect(validateFieldValue(field, 'test@example.com').length).toBe(0);
    });

    it('should validate number range', () => {
      const field = {
        type: 'number',
        config: { label: 'Age', min: 0, max: 100 },
      };
      expect(validateFieldValue(field, '50').length).toBe(0);
      expect(validateFieldValue(field, '-5').length).toBeGreaterThan(0);
      expect(validateFieldValue(field, '150').length).toBeGreaterThan(0);
      expect(validateFieldValue(field, 'not-a-number').length).toBeGreaterThan(0);
    });

    it('should validate text length', () => {
      const field = {
        type: 'text',
        config: { label: 'Name', minLength: 2, maxLength: 10 },
      };
      expect(validateFieldValue(field, 'A').length).toBeGreaterThan(0);
      expect(validateFieldValue(field, 'ValidName').length).toBe(0);
      expect(validateFieldValue(field, 'ThisNameIsWayTooLong').length).toBeGreaterThan(0);
    });

    it('should validate radio options', () => {
      const field = {
        type: 'radio',
        config: {
          label: 'Color',
          options: [
            { value: 'red', label: 'Red' },
            { value: 'blue', label: 'Blue' },
          ],
        },
      };
      expect(validateFieldValue(field, 'red').length).toBe(0);
      expect(validateFieldValue(field, 'green').length).toBeGreaterThan(0);
    });

    it('should validate checkbox options', () => {
      const field = {
        type: 'checkbox',
        config: {
          label: 'Interests',
          options: [
            { value: 'sports', label: 'Sports' },
            { value: 'music', label: 'Music' },
          ],
        },
      };
      expect(validateFieldValue(field, ['sports']).length).toBe(0);
      expect(validateFieldValue(field, ['invalid']).length).toBeGreaterThan(0);
      expect(validateFieldValue(field, 'not-array').length).toBeGreaterThan(0);
    });
  });

  describe('Form Level Validation', () => {
    it('should return no errors for valid submission', () => {
      const fields = [
        {
          id: 'name',
          type: 'text',
          config: { label: 'Name', required: true },
        },
        {
          id: 'email',
          type: 'email',
          config: { label: 'Email', required: true },
        },
      ];

      const data = {
        name: 'John Doe',
        email: 'john@example.com',
      };

      const errors = validateSubmission(fields, data);
      expect(errors).toBeNull();
    });

    it('should return errors for invalid submission', () => {
      const fields = [
        {
          id: 'name',
          type: 'text',
          config: { label: 'Name', required: true },
        },
        {
          id: 'email',
          type: 'email',
          config: { label: 'Email', required: true },
        },
      ];

      const data = {
        name: '',
        email: 'invalid-email',
      };

      const errors = validateSubmission(fields, data);
      expect(errors).not.toBeNull();
      expect(Object.keys(errors!).length).toBe(2);
      expect(errors!['name'].length).toBeGreaterThan(0);
      expect(errors!['email'].length).toBeGreaterThan(0);
    });

    it('should ignore extra fields not in form definition', () => {
      const fields = [
        {
          id: 'name',
          type: 'text',
          config: { label: 'Name', required: true },
        },
      ];

      const data = {
        name: 'John',
        extraField: 'should be ignored',
      };

      const errors = validateSubmission(fields, data);
      expect(errors).toBeNull();
    });
  });
});
