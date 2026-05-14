const bcrypt = require('bcryptjs');
const Joi = require('joi');
const { User } = require('../models');
const jwtService = require('./jwtService');
const logger = require('../utils/logger');

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).required(),
  name: Joi.string().min(1).max(100).required(),
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required(),
});

const register = async (data) => {
  const { error, value } = registerSchema.validate(data);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const { email, password, name } = value;

  const existingUser = await User.findOne({ where: { email } });
  if (existingUser) {
    throw { statusCode: 409, message: 'Email already registered' };
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await User.create({
    email,
    passwordHash,
    name,
  });

  const accessToken = jwtService.generateAccessToken(user);
  const refreshToken = await jwtService.generateRefreshToken(user);

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      avatarUrl: user.avatarUrl,
    },
    accessToken,
    refreshToken,
  };
};

const login = async (data) => {
  const { error, value } = loginSchema.validate(data);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const { email, password } = value;

  const user = await User.findOne({ where: { email } });
  if (!user) {
    throw { statusCode: 401, message: 'Invalid credentials' };
  }

  if (!user.isActive) {
    throw { statusCode: 403, message: 'Account disabled' };
  }

  const isValid = await bcrypt.compare(password, user.passwordHash);
  if (!isValid) {
    throw { statusCode: 401, message: 'Invalid credentials' };
  }

  user.lastLoginAt = new Date();
  await user.save();

  const accessToken = jwtService.generateAccessToken(user);
  const refreshToken = await jwtService.generateRefreshToken(user);

  return {
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      avatarUrl: user.avatarUrl,
    },
    accessToken,
    refreshToken,
  };
};

const refreshToken = async (token) => {
  const user = await jwtService.validateRefreshToken(token);
  if (!user) {
    throw { statusCode: 401, message: 'Invalid refresh token' };
  }

  const accessToken = jwtService.generateAccessToken(user);

  return {
    accessToken,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isAdmin: user.isAdmin,
      avatarUrl: user.avatarUrl,
    },
  };
};

const logout = async (token) => {
  await jwtService.revokeRefreshToken(token);
  return true;
};

const getCurrentUser = async (userId) => {
  const user = await User.findByPk(userId);
  if (!user) {
    throw { statusCode: 404, message: 'User not found' };
  }

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isAdmin: user.isAdmin,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
};

module.exports = {
  register,
  login,
  refreshToken,
  logout,
  getCurrentUser,
};
