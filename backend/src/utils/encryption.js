const crypto = require('crypto');
const config = require('../config');

const ALGORITHM = 'aes-256-cbc';

const encrypt = (text) => {
  if (!text) return null;
  
  const key = Buffer.from(config.encryption.aesKey);
  const iv = Buffer.from(config.encryption.aesIv);
  
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  return encrypted;
};

const decrypt = (encryptedText) => {
  if (!encryptedText) return null;
  
  const key = Buffer.from(config.encryption.aesKey);
  const iv = Buffer.from(config.encryption.aesIv);
  
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
};

const hashPassword = (password) => {
  return crypto
    .createHash('sha256')
    .update(password + config.encryption.aesKey)
    .digest('hex');
};

module.exports = {
  encrypt,
  decrypt,
  hashPassword,
};
