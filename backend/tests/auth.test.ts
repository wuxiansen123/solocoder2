import request from 'supertest';
import { app } from '../src/index';
import { User } from '../src/models';
import { hashPassword } from '../src/services/jwtService';

describe('Auth API', () => {
  beforeEach(async () => {
    await User.destroy({ where: {}, force: true });
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user', async () => {
      const response = await request(app).post('/api/auth/register').send({
        email: 'test@example.com',
        password: 'Test@123',
        name: 'Test User',
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('test@example.com');
      expect(response.body.data.accessToken).toBeDefined();
      expect(response.body.data.refreshToken).toBeDefined();
    });

    it('should reject weak passwords', async () => {
      const response = await request(app).post('/api/auth/register').send({
        email: 'test@example.com',
        password: 'weak',
        name: 'Test User',
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it('should reject duplicate emails', async () => {
      await User.create({
        email: 'test@example.com',
        password_hash: await hashPassword('Test@123'),
        name: 'Existing User',
      });

      const response = await request(app).post('/api/auth/register').send({
        email: 'test@example.com',
        password: 'Test@1234',
        name: 'New User',
      });

      expect(response.status).toBe(409);
    });
  });

  describe('POST /api/auth/login', () => {
    it('should login with valid credentials', async () => {
      const passwordHash = await hashPassword('Test@123');
      await User.create({
        email: 'test@example.com',
        password_hash: passwordHash,
        name: 'Test User',
      });

      const response = await request(app).post('/api/auth/login').send({
        email: 'test@example.com',
        password: 'Test@123',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.accessToken).toBeDefined();
    });

    it('should reject invalid credentials', async () => {
      const passwordHash = await hashPassword('Test@123');
      await User.create({
        email: 'test@example.com',
        password_hash: passwordHash,
        name: 'Test User',
      });

      const response = await request(app).post('/api/auth/login').send({
        email: 'test@example.com',
        password: 'Wrong@123',
      });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/auth/me', () => {
    it('should get current user with valid token', async () => {
      const passwordHash = await hashPassword('Test@123');
      const user = await User.create({
        email: 'test@example.com',
        password_hash: passwordHash,
        name: 'Test User',
      });

      const loginResponse = await request(app).post('/api/auth/login').send({
        email: 'test@example.com',
        password: 'Test@123',
      });

      const token = loginResponse.body.data.accessToken;

      const response = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user.email).toBe('test@example.com');
    });

    it('should reject request without token', async () => {
      const response = await request(app).get('/api/auth/me');

      expect(response.status).toBe(401);
    });
  });
});
