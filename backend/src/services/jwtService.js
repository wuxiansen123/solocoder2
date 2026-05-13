const jwt = require('jsonwebtoken');
const config = require('../config');
const { RefreshToken } = require('../models');
const { v4: uuidv4 } = require('uuid');

const generateAccessToken = (user) => {
  return jwt.sign(
    { id: user.id, email: user.email },
    config.jwt.accessTokenSecret,
    { expiresIn: config.jwt.accessTokenExpiresIn }
  );
};

const generateRefreshToken = async (user, rememberMe = false) => {
  const expiresInDays = rememberMe ? 30 : 7;
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + expiresInDays);

  const token = uuidv4();

  await RefreshToken.create({
    userId: user.id,
    token,
    expiresAt,
  });

  return token;
};

const verifyRefreshToken = async (token) => {
  const refreshToken = await RefreshToken.findOne({
    where: {
      token,
      isRevoked: false,
    },
  });

  if (!refreshToken) {
    return null;
  }

  if (new Date() > refreshToken.expiresAt) {
    return null;
  }

  return refreshToken;
};

const revokeRefreshToken = async (token) => {
  return RefreshToken.update(
    { isRevoked: true },
    { where: { token } }
  );
};

const revokeAllUserRefreshTokens = async (userId) => {
  return RefreshToken.update(
    { isRevoked: true },
    { where: { userId } }
  );
};

const rotateRefreshToken = async (oldToken, user) => {
  await revokeRefreshToken(oldToken);
  return generateRefreshToken(user);
};

module.exports = {
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  revokeRefreshToken,
  revokeAllUserRefreshTokens,
  rotateRefreshToken,
};
