const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { ApiToken, TeamMember } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const TOKEN_PREFIX = 'fb_';
const TOKEN_LENGTH = 32;
const SALT_ROUNDS = 10;

const generateToken = () => {
  const randomPart = crypto.randomBytes(TOKEN_LENGTH / 2).toString('hex');
  return `${TOKEN_PREFIX}${randomPart}`;
};

const hashToken = async (token) => {
  return bcrypt.hash(token, SALT_ROUNDS);
};

const verifyToken = async (token, hash) => {
  return bcrypt.compare(token, hash);
};

const createApiToken = async (teamId, userId, config) => {
  const member = await TeamMember.findOne({
    where: { teamId, userId },
  });

  if (!member) {
    throw new AppError('Not a member of this team', 403);
  }

  if (member.role !== 'admin') {
    throw new AppError('Only team admins can create API tokens', 403);
  }

  const token = generateToken();
  const tokenHash = await hashToken(token);

  const apiToken = await ApiToken.create({
    teamId,
    userId,
    name: config.name,
    description: config.description,
    tokenHash,
    tokenPrefix: TOKEN_PREFIX,
    permissions: config.permissions || {
      read: true,
      write: false,
      manage: false,
    },
    expiresAt: config.expiresAt ? new Date(config.expiresAt) : null,
  });

  return {
    token: `${tokenPrefix}${token}`,
    tokenRecord: apiToken,
  };
};

const getTeamTokens = async (teamId, userId) => {
  const member = await TeamMember.findOne({
    where: { teamId, userId },
  });

  if (!member) {
    throw new AppError('Not a member of this team', 403);
  }

  const tokens = await ApiToken.findAll({
    where: { teamId },
    order: [['created_at', 'DESC']],
  });

  return tokens.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    tokenPrefix: t.tokenPrefix,
    permissions: t.permissions,
    expiresAt: t.expiresAt,
    lastUsedAt: t.lastUsedAt,
    isActive: t.isActive,
    createdAt: t.created_at,
  }));
};

const revokeToken = async (tokenId, teamId, userId) => {
  const token = await ApiToken.findByPk(tokenId);

  if (!token) {
    throw new AppError('Token not found', 404);
  }

  if (token.teamId !== teamId) {
    throw new AppError('Token does not belong to this team', 403);
  }

  const member = await TeamMember.findOne({
    where: { teamId, userId },
  });

  if (!member || member.role !== 'admin') {
    throw new AppError('Only team admins can revoke API tokens', 403);
  }

  await token.update({ isActive: false });

  return { success: true };
};

const validateToken = async (token) => {
  if (!token || !token.startsWith(TOKEN_PREFIX)) {
    return null;
  }

  const tokens = await ApiToken.findAll({
    where: {
      tokenPrefix: TOKEN_PREFIX,
      isActive: true,
    },
  });

  for (const tokenRecord of tokens) {
    try {
      const isValid = await verifyToken(token, tokenRecord.tokenHash);
      if (isValid) {
        if (tokenRecord.expiresAt && new Date() > tokenRecord.expiresAt) {
          return null;
        }

        await tokenRecord.update({ lastUsedAt: new Date() });

        return {
          token: tokenRecord,
          teamId: tokenRecord.teamId,
          userId: tokenRecord.userId,
          permissions: tokenRecord.permissions,
        };
      }
    } catch (error) {
      logger.error('Token verification error:', error);
    }
  }

  return null;
};

const checkPermission = (token, permission) => {
  if (!token) return false;
  return token.permissions?.[permission] === true;
};

module.exports = {
  createApiToken,
  getTeamTokens,
  revokeToken,
  validateToken,
  checkPermission,
  generateToken,
  hashToken,
  verifyToken,
};
