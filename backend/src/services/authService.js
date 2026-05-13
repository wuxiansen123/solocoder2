const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { User, RefreshToken, Team, TeamMember } = require('../models');
const jwtService = require('./jwtService');
const cacheService = require('./cacheService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const validateEmail = (email) => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

const validatePassword = (password) => {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must contain at least one number';
  }
  return null;
};

const register = async (email, password, name) => {
  if (!email || !password || !name) {
    throw new AppError('Email, password, and name are required', 400);
  }

  if (!validateEmail(email)) {
    throw new AppError('Invalid email format', 400);
  }

  const passwordError = validatePassword(password);
  if (passwordError) {
    throw new AppError(passwordError, 400);
  }

  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    throw new AppError('Email already registered', 409);
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const user = await User.create({
    email,
    passwordHash,
    name,
  });

  const teamName = `${name}'s Team`;
  const team = await Team.create({
    name: teamName,
    ownerId: user.id,
    description: 'Personal workspace',
  });

  await TeamMember.create({
    teamId: team.id,
    userId: user.id,
    role: 'admin',
    joinedAt: new Date(),
  });

  return {
    user: user.toJSON(),
    team: team.toJSON(),
  };
};

const login = async (email, password) => {
  if (!email || !password) {
    throw new AppError('Email and password are required', 400);
  }

  const user = await User.findOne({ where: { email } });
  if (!user) {
    throw new AppError('Invalid credentials', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is disabled', 401);
  }

  const isValidPassword = await user.validatePassword(password);
  if (!isValidPassword) {
    throw new AppError('Invalid credentials', 401);
  }

  await user.update({ lastLoginAt: new Date() });

  const accessToken = jwtService.generateAccessToken(user);
  const refreshToken = jwtService.generateRefreshToken(user);

  const refreshExpiration = jwtService.getExpirationTime(refreshToken);

  await RefreshToken.destroy({ where: { userId: user.id } });

  await RefreshToken.create({
    userId: user.id,
    token: refreshToken,
    expiresAt: refreshExpiration,
    isRevoked: false,
  });

  const expiresIn = 7 * 24 * 60 * 60;
  await cacheService.cacheRefreshToken(user.id, refreshToken, expiresIn);

  return {
    user: user.toJSON(),
    accessToken,
    refreshToken,
  };
};

const refreshAccessToken = async (refreshToken) => {
  if (!refreshToken) {
    throw new AppError('Refresh token is required', 400);
  }

  const decoded = jwtService.verifyRefreshToken(refreshToken);
  if (!decoded) {
    throw new AppError('Invalid refresh token', 401);
  }

  const cachedToken = await cacheService.getCachedRefreshToken(decoded.id);
  if (!cachedToken || cachedToken !== refreshToken) {
    const dbToken = await RefreshToken.findOne({
      where: {
        userId: decoded.id,
        token: refreshToken,
        isRevoked: false,
      },
    });

    if (!dbToken || dbToken.expiresAt < new Date()) {
      throw new AppError('Refresh token is invalid or expired', 401);
    }
  }

  const user = await User.findByPk(decoded.id);
  if (!user || !user.isActive) {
    throw new AppError('User not found or account disabled', 401);
  }

  const newAccessToken = jwtService.generateAccessToken(user);

  return {
    accessToken: newAccessToken,
    user: user.toJSON(),
  };
};

const logout = async (refreshToken) => {
  if (!refreshToken) {
    return;
  }

  const decoded = jwtService.decodeToken(refreshToken);
  if (decoded && decoded.id) {
    await cacheService.invalidateRefreshToken(decoded.id);
  }

  await RefreshToken.update(
    { isRevoked: true },
    { where: { token: refreshToken } }
  );
};

const getCurrentUser = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError('User not found', 404);
  }

  return user.toJSON();
};

module.exports = {
  register,
  login,
  refreshAccessToken,
  logout,
  getCurrentUser,
  validateEmail,
  validatePassword,
};
