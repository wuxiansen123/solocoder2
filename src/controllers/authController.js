const Joi = require('joi');
const authService = require('../services/authService');
const { catchAsync } = require('../middleware/errorHandler');

const registerSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().min(6).max(128).required(),
  name: Joi.string().min(1).max(100).required(),
  organizationName: Joi.string().min(1).max(200),
  role: Joi.string().valid('admin', 'project_manager', 'member')
});

const loginSchema = Joi.object({
  email: Joi.string().email().required(),
  password: Joi.string().required()
});

const updateProfileSchema = Joi.object({
  name: Joi.string().min(1).max(100),
  phone: Joi.string().max(20),
  avatar_url: Joi.string().uri().allow(''),
  position: Joi.string().max(100),
  timezone: Joi.string().max(50),
  preferences: Joi.object()
});

const changePasswordSchema = Joi.object({
  oldPassword: Joi.string().required(),
  newPassword: Joi.string().min(6).max(128).required()
});

const authController = {
  register: catchAsync(async (req, res) => {
    const validated = await registerSchema.validateAsync(req.body, { abortEarly: false });
    const user = await authService.register(validated);
    
    res.status(201).json({
      success: true,
      message: '注册成功',
      data: user
    });
  }),

  login: catchAsync(async (req, res) => {
    const validated = await loginSchema.validateAsync(req.body, { abortEarly: false });
    const result = await authService.login(validated.email, validated.password);
    
    res.status(200).json({
      success: true,
      message: '登录成功',
      data: result
    });
  }),

  getCurrentUser: catchAsync(async (req, res) => {
    const user = await authService.getCurrentUser(req.user.id);
    
    res.status(200).json({
      success: true,
      data: user
    });
  }),

  updateProfile: catchAsync(async (req, res) => {
    const validated = await updateProfileSchema.validateAsync(req.body, { abortEarly: false });
    const user = await authService.updateProfile(req.user.id, validated);
    
    res.status(200).json({
      success: true,
      message: '个人信息更新成功',
      data: user
    });
  }),

  changePassword: catchAsync(async (req, res) => {
    const validated = await changePasswordSchema.validateAsync(req.body, { abortEarly: false });
    const result = await authService.changePassword(
      req.user.id, 
      validated.oldPassword, 
      validated.newPassword
    );
    
    res.status(200).json({
      success: true,
      message: '密码修改成功',
      data: result
    });
  }),

  logout: catchAsync(async (req, res) => {
    res.status(200).json({
      success: true,
      message: '登出成功'
    });
  })
};

module.exports = authController;
