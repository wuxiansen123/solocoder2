const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User, Organization } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const authService = {
  async register(userData) {
    const { email, password, name, organizationName, role = 'member' } = userData;
    
    const existingUser = await User.findOne({ where: { email } });
    if (existingUser) {
      throw new AppError('邮箱已被注册', 409, 'EMAIL_ALREADY_EXISTS');
    }

    let organization;
    if (organizationName) {
      organization = await Organization.create({
        name: organizationName,
        industry: 'General'
      });
    } else {
      organization = await Organization.findOne({ where: { name: '默认组织' } });
      if (!organization) {
        organization = await Organization.create({
          name: '默认组织',
          industry: 'General'
        });
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);
    
    const user = await User.create({
      organization_id: organization.id,
      email,
      password_hash: passwordHash,
      name,
      role,
      email_verified_at: null
    });

    logger.info(`用户注册成功: ${email}`);
    return this.formatUser(user);
  },

  async login(email, password) {
    const user = await User.findOne({
      where: { email },
      include: [{ model: Organization, as: 'organization' }]
    });

    if (!user) {
      throw new AppError('邮箱或密码错误', 401, 'INVALID_CREDENTIALS');
    }

    if (!user.is_active) {
      throw new AppError('账户已被禁用', 401, 'ACCOUNT_DISABLED');
    }

    const isPasswordValid = await bcrypt.compare(password, user.password_hash);
    if (!isPasswordValid) {
      throw new AppError('邮箱或密码错误', 401, 'INVALID_CREDENTIALS');
    }

    await user.update({ last_login_at: new Date() });

    const token = this.generateToken(user);
    
    logger.info(`用户登录成功: ${email}`);
    return {
      user: this.formatUser(user),
      token,
      tokenExpiresIn: config.jwt.expiresIn
    };
  },

  async getCurrentUser(userId) {
    const user = await User.findByPk(userId, {
      include: [{ model: Organization, as: 'organization' }]
    });
    
    if (!user) {
      throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
    }

    return this.formatUser(user);
  },

  async updateProfile(userId, updateData) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
    }

    const allowedFields = ['name', 'phone', 'avatar_url', 'position', 'timezone', 'preferences'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    await user.update(filteredData);
    return this.formatUser(user);
  },

  async changePassword(userId, oldPassword, newPassword) {
    const user = await User.findByPk(userId);
    if (!user) {
      throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
    }

    const isPasswordValid = await bcrypt.compare(oldPassword, user.password_hash);
    if (!isPasswordValid) {
      throw new AppError('当前密码错误', 400, 'INVALID_OLD_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await user.update({ password_hash: passwordHash });

    logger.info(`用户密码已更新: ${user.email}`);
    return { success: true };
  },

  generateToken(user) {
    return jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role,
        organization_id: user.organization_id
      },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );
  },

  formatUser(user) {
    const json = user.toJSON ? user.toJSON() : user;
    return {
      id: json.id,
      email: json.email,
      phone: json.phone,
      name: json.name,
      avatarUrl: json.avatar_url,
      role: json.role,
      position: json.position,
      employeeNumber: json.employee_number,
      organizationId: json.organization_id,
      departmentId: json.department_id,
      timezone: json.timezone,
      preferences: json.preferences,
      isActive: json.is_active,
      emailVerifiedAt: json.email_verified_at,
      lastLoginAt: json.last_login_at,
      lastActiveAt: json.last_active_at,
      createdAt: json.created_at,
      organization: json.organization ? {
        id: json.organization.id,
        name: json.organization.name
      } : null
    };
  }
};

module.exports = authService;
