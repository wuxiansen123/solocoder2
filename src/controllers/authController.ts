import { Request, Response } from 'express';
import { db } from '../config';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import logger from '../utils/logger';

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

export const login = async (req: Request, res: Response) => {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      return res.status(400).json({ code: 400, message: 'Username and password are required', data: null });
    }

    const result = await db.query(
      `SELECT * FROM users WHERE username = $1 AND status = 'active'`,
      [username]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ code: 401, message: 'Invalid credentials', data: null });
    }

    const user = result.rows[0];
    const isValidPassword = await bcrypt.compare(password, user.password_hash);

    if (!isValidPassword) {
      return res.status(401).json({ code: 401, message: 'Invalid credentials', data: null });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    logger.info('User logged in', { userId: user.id, username: user.username });
    res.json({
      code: 0,
      message: 'success',
      data: {
        token,
        user: {
          id: user.id,
          username: user.username,
          role: user.role
        }
      }
    });
  } catch (error) {
    logger.error('Login failed', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const createUser = async (req: Request, res: Response) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ code: 400, message: 'Username and password are required', data: null });
    }

    const existingUser = await db.query(
      `SELECT id FROM users WHERE username = $1`,
      [username]
    );

    if (existingUser.rows.length > 0) {
      return res.status(409).json({ code: 409, message: 'Username already exists', data: null });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const result = await db.query(
      `INSERT INTO users (username, password_hash, role, status, created_at)
       VALUES ($1, $2, $3, 'active', NOW())
       RETURNING id, username, role, status`,
      [username, passwordHash, role || 'viewer']
    );

    logger.info('User created', { username });
    res.json({ code: 0, message: 'success', data: result.rows[0] });
  } catch (error) {
    logger.error('Failed to create user', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listUsers = async (req: Request, res: Response) => {
  try {
    const result = await db.query(
      `SELECT id, username, role, status, created_at FROM users ORDER BY created_at DESC`
    );

    res.json({ code: 0, message: 'success', data: result.rows });
  } catch (error) {
    logger.error('Failed to list users', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
