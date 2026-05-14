module.exports = async () => {
  process.env.NODE_ENV = 'test';
  process.env.JWT_ACCESS_TOKEN_SECRET = 'test-access-secret';
  process.env.JWT_REFRESH_TOKEN_SECRET = 'test-refresh-secret';
  process.env.AES_ENCRYPTION_KEY = '12345678901234567890123456789012';
  process.env.AES_IV = '1234567890123456';
};
