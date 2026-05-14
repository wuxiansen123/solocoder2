const { encrypt, decrypt } = require('../src/utils/encryption');

describe('Encryption', () => {
  test('should encrypt and decrypt text', () => {
    const originalText = 'mySecretPassword123';
    const encrypted = encrypt(originalText);
    const decrypted = decrypt(encrypted);

    expect(encrypted).not.toBe(originalText);
    expect(encrypted).toBeDefined();
    expect(decrypted).toBe(originalText);
  });

  test('should handle null values', () => {
    expect(encrypt(null)).toBeNull();
    expect(decrypt(null)).toBeNull();
  });

  test('should produce different ciphertext for same plaintext', () => {
    const text = 'test';
    const encrypted1 = encrypt(text);
    const encrypted2 = encrypt(text);

    expect(encrypted1).not.toBe(encrypted2);
    expect(decrypt(encrypted1)).toBe(text);
    expect(decrypt(encrypted2)).toBe(text);
  });
});
