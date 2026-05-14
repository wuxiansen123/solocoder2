const jwt = require('jsonwebtoken');
const config = require('../config');
const { RefreshToken, User } = require('../models');
const { encrypt, decrypt } = require('../utils/encryption');

const parseDuration = (duration) => {
  const match = duration.match(/^(\d+)([smhd])$/);
  if (!match) return 900;
  
  const value = parseInt(match[1], 10);
  const unit = match[2];
  
  const multipliers = { s: 1, m: 60, h: 3600, d: 86400 };
  return value * (multipliers[unit] || 1);
};

const generateAccessToken = (user) => {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
    },
    config.jwt.accessTokenSecret,
    { expiresIn: config.jwt.accessTokenExpiry }
  );
};

const generateRefreshToken = async (user) => {
  const token = jwt.sign(
    { id: user.id },
    config.jwt.refreshTokenSecret,
    { expiresIn: config.jwt.refreshTokenExpiry }
  );

  const expiresInSeconds = parseDuration(config.jwt.refreshTokenExpiry);
  const expiresAt = new Date(Date.now() + expiresInSeconds * 1000);

  await RefreshToken.create({
    userId: user.id,
    tokenHash: encrypt(token),
    expiresAt,
  });

  return token;
};

const validateRefreshToken = async (token) => {
  try {
    const decoded = jwt.verify(token, config.jwt.refreshTokenSecret);
    const encryptedToken = encrypt(token);

    const refreshToken = await RefreshToken.findOne({
      where: {
        userId: decoded.id,
        tokenHash: encryptedToken,
        revokedAt: null,
      },
      include: [{ model: User, as: 'user' }],
    });

    if (!refreshToken || new Date() > refreshToken.expiresAt) {
      return null;
    }

    return refreshToken.user;
  } catch (error) {
    return null;
  }
};

const revokeRefreshToken = async (token) => {
  try {
    const encryptedToken = encrypt(token);
    const refreshToken = await RefreshToken.findOne({
      where: { tokenHash: encryptedToken },
    });

    if (refreshToken) {
      refreshToken.revokedAt = new Date();
      await refreshToken.save();
    }

    return true;
  } catch {
    return false;
  }
};

const revokeAllUserTokens = async (userId) => {
  await RefreshToken.update(
    { revokedAt: new Date() },
    { where: { userId, revokedAt: null } }
  );
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  validateRefreshToken,
  revokeRefreshToken,
  revokeAllUserTokens,
};
