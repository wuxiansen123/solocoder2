const bcrypt = require('bcryptjs');
const { User } = require('../models');
const { AppError } = require('../middleware');
const jwtService = require('./jwtService');

const validatePasswordStrength = (password) => {
  if (password.length < 8) {
    return 'Password must be at least 8 characters long';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must contain at least one lowercase letter';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must contain at least one uppercase letter';
  }
  if (!/\d/.test(password)) {
    return 'Password must contain at least one number';
  }
  return null;
};

const register = async ({ email, password, name }) => {
  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    throw new AppError('Email already registered', 409);
  }

  const passwordError = validatePasswordStrength(password);
  if (passwordError) {
    throw new AppError(passwordError, 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    email,
    passwordHash,
    name,
    emailVerifiedAt: null,
  });

  return user;
};

const login = async ({ email, password, rememberMe }) => {
  const user = await User.findOne({ where: { email } });

  if (!user) {
    throw new AppError('Invalid email or password', 401);
  }

  if (!user.isActive) {
    throw new AppError('Account is disabled', 401);
  }

  const isPasswordValid = await user.validatePassword(password);
  if (!isPasswordValid) {
    throw new AppError('Invalid email or password', 401);
  }

  await user.update({ lastLoginAt: new Date() });

  const accessToken = jwtService.generateAccessToken(user);
  const refreshToken = await jwtService.generateRefreshToken(user, rememberMe);

  return {
    user,
    accessToken,
    refreshToken,
  };
};

const refreshToken = async (refreshToken) => {
  const tokenRecord = await jwtService.verifyRefreshToken(refreshToken);

  if (!tokenRecord) {
    throw new AppError('Invalid or expired refresh token', 401);
  }

  const user = await User.findByPk(tokenRecord.userId);

  if (!user || !user.isActive) {
    throw new AppError('User not found or disabled', 401);
  }

  const newAccessToken = jwtService.generateAccessToken(user);
  const newRefreshToken = await jwtService.rotateRefreshToken(refreshToken, user);

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

const logout = async (refreshToken) => {
  if (refreshToken) {
    await jwtService.revokeRefreshToken(refreshToken);
  }
  return true;
};

const logoutAll = async (userId) => {
  await jwtService.revokeAllUserRefreshTokens(userId);
  return true;
};

const googleOAuthLogin = async ({ googleId, email, name, avatarUrl }) => {
  let user = await User.findOne({ where: { googleId } });

  if (!user) {
    user = await User.findOne({ where: { email } });

    if (user) {
      await user.update({
        googleId,
        name: name || user.name,
        avatarUrl: avatarUrl || user.avatarUrl,
        emailVerifiedAt: new Date(),
      });
    } else {
      user = await User.create({
        email,
        name,
        googleId,
        avatarUrl,
        passwordHash: null,
        emailVerifiedAt: new Date(),
      });
    }
  } else {
    await user.update({
      name: name || user.name,
      avatarUrl: avatarUrl || user.avatarUrl,
      lastLoginAt: new Date(),
    });
  }

  const accessToken = jwtService.generateAccessToken(user);
  const refreshToken = await jwtService.generateRefreshToken(user, true);

  return {
    user,
    accessToken,
    refreshToken,
  };
};

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  logoutAll,
  googleOAuthLogin,
  validatePasswordStrength,
};
