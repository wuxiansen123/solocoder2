import { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import config from '../config';
import { User } from '../models';

export const login = async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    const user = await User.findOne({ where: { username } });
    if (!user) {
      return res.status(401).json({
        code: 401,
        data: null,
        message: '用户名或密码错误',
      });
    }

    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      return res.status(401).json({
        code: 401,
        data: null,
        message: '用户名或密码错误',
      });
    }

    if (!user.isActive) {
      return res.status(403).json({
        code: 403,
        data: null,
        message: '账户已被禁用',
      });
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = jwt.sign(
      {
        id: user.id,
        username: user.username,
        email: user.email,
        role: user.role,
      },
      config.jwt.secret,
      { expiresIn: config.jwt.expiresIn }
    );

    res.json({
      code: 0,
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          fullName: user.fullName,
          role: user.role,
        },
      },
      message: '登录成功',
    });
  } catch (error: any) {
    res.status(500).json({
      code: 500,
      data: null,
      message: error.message,
    });
  }
};

export const getCurrentUser = async (req: any, res: Response) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ['id', 'username', 'email', 'fullName', 'role', 'createdAt'],
    });

    res.json({
      code: 0,
      data: user,
      message: 'success',
    });
  } catch (error: any) {
    res.status(500).json({
      code: 500,
      data: null,
      message: error.message,
    });
  }
};
