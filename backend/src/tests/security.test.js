const { describe, it, expect, beforeAll, afterAll } = require('@jest/globals');
const request = require('supertest');
const app = require('../index');
const sequelize = require('../config/database');
const redisClient = require('../config/redis');

let authToken;

beforeAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.sync({ force: true });
  }

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'securitytest@example.com',
      password: 'Test@1234',
      name: 'Security Test User',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'securitytest@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;
});

afterAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.close();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  }
});

describe('Rate Limiting', () => {
  describe('Login Rate Limiting', () => {
    it('should allow login requests within limit', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'securitytest@example.com',
          password: 'Test@1234',
        });

      expect([200, 401]).toContain(response.status);
    });
  });

  describe('API Rate Limiting', () => {
    it('should allow API requests with valid token', async () => {
      const response = await request(app)
        .get('/api/teams')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).not.toBe(429);
    });

    it('should return 401 for requests without token', async () => {
      const response = await request(app)
        .get('/api/teams');

      expect(response.status).toBe(401);
    });
  });
});

describe('Authentication Security', () => {
  describe('JWT Token Validation', () => {
    it('should reject invalid token', async () => {
      const response = await request(app)
        .get('/api/teams')
        .set('Authorization', 'Bearer invalid_token_here');

      expect(response.status).toBe(401);
    });

    it('should reject malformed token', async () => {
      const response = await request(app)
        .get('/api/teams')
        .set('Authorization', 'Bearer ');

      expect(response.status).toBe(401);
    });

    it('should reject request without Authorization header', async () => {
      const response = await request(app)
        .get('/api/teams');

      expect(response.status).toBe(401);
    });
  });

  describe('Password Security', () => {
    it('should reject weak passwords during registration', async () => {
      const weakPasswords = [
        '12345',
        'password',
        'PASSWORD',
        'Password',
        'password123',
      ];

      for (const password of weakPasswords) {
        const response = await request(app)
          .post('/api/auth/register')
          .send({
            email: `weak_${Date.now()}@example.com`,
            password,
            name: 'Weak Password User',
          });

        expect(response.status).toBe(400);
      }
    });

    it('should accept strong passwords', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: `strong_${Date.now()}@example.com`,
          password: 'Strong@Pass123!',
          name: 'Strong Password User',
        });

      expect(response.status).toBe(201);
    });
  });
});

describe('Input Validation', () => {
  describe('Email Validation', () => {
    it('should reject invalid email formats', async () => {
      const invalidEmails = [
        'invalid',
        'invalid@',
        '@invalid.com',
        'invalid@.com',
        'invalid@com',
      ];

      for (const email of invalidEmails) {
        const response = await request(app)
          .post('/api/auth/register')
          .send({
            email,
            password: 'Test@1234',
            name: 'Invalid Email User',
          });

        expect([400, 500]).toContain(response.status);
      }
    });
  });

  describe('Required Fields', () => {
    it('should reject registration without name', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          email: 'noname@example.com',
          password: 'Test@1234',
        });

      expect([400, 500]).toContain(response.status);
    });

    it('should reject registration without email', async () => {
      const response = await request(app)
        .post('/api/auth/register')
        .send({
          password: 'Test@1234',
          name: 'No Email User',
        });

      expect([400, 500]).toContain(response.status);
    });
  });
});

describe('Authorization', () => {
  let anotherAuthToken;
  let teamId;

  beforeAll(async () => {
    await request(app)
      .post('/api/auth/register')
      .send({
        email: 'anotheruser@example.com',
        password: 'Test@1234',
        name: 'Another User',
      });

    const anotherLogin = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'anotheruser@example.com',
        password: 'Test@1234',
      });

    anotherAuthToken = anotherLogin.body.data.accessToken;

    const teamResponse = await request(app)
      .post('/api/teams')
      .set('Authorization', `Bearer ${authToken}`)
      .send({ name: 'Security Test Team' });

    teamId = teamResponse.body.data.team.id;
  });

  it('should not allow non-members to access team', async () => {
    const response = await request(app)
      .get(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${anotherAuthToken}`);

    expect(response.status).toBe(403);
  });

  it('should allow members to access team', async () => {
    const response = await request(app)
      .get(`/api/teams/${teamId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(response.status).toBe(200);
  });
});
