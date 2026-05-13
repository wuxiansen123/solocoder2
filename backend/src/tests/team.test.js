const { describe, it, expect, beforeEach, afterAll } = require('@jest/globals');
const request = require('supertest');
const app = require('../index');
const sequelize = require('../config/database');
const redisClient = require('../config/redis');

let authToken;
let anotherAuthToken;
let teamId;

beforeAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.sync({ force: true });
  }

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'teamadmin@example.com',
      password: 'Test@1234',
      name: 'Team Admin',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'teamadmin@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'teammember@example.com',
      password: 'Test@1234',
      name: 'Team Member',
    });

  const anotherLoginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'teammember@example.com',
      password: 'Test@1234',
    });

  anotherAuthToken = anotherLoginResponse.body.data.accessToken;
});

afterAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.close();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  }
});

describe('Team API', () => {
  describe('POST /api/teams', () => {
    it('should create a new team', async () => {
      const response = await request(app)
        .post('/api/teams')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'My Team' });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.team.name).toBe('My Team');
      expect(response.body.data.role).toBe('admin');

      teamId = response.body.data.team.id;
    });
  });

  describe('GET /api/teams', () => {
    it('should list my teams', async () => {
      const response = await request(app)
        .get('/api/teams')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.teams.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/teams/:teamId', () => {
    it('should get team details', async () => {
      const response = await request(app)
        .get(`/api/teams/${teamId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.team.id).toBe(teamId);
    });
  });

  describe('Team Invitations', () => {
    let inviteCode;

    it('should generate an invitation link', async () => {
      const response = await request(app)
        .post(`/api/teams/${teamId}/invite`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.inviteUrl).toBeDefined();

      inviteCode = response.body.data.inviteCode;
    });

    it('should join team via invitation', async () => {
      const response = await request(app)
        .post(`/api/teams/join/${inviteCode}`)
        .set('Authorization', `Bearer ${anotherAuthToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.role).toBe('editor');
    });

    it('should return 404 for invalid invitation code', async () => {
      const response = await request(app)
        .post('/api/teams/join/invalid-code')
        .set('Authorization', `Bearer ${anotherAuthToken}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });
  });

  describe('Team Members', () => {
    it('should list team members', async () => {
      const response = await request(app)
        .get(`/api/teams/${teamId}/members`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.members.length).toBe(2);
    });

    it('should update member role', async () => {
      const membersResponse = await request(app)
        .get(`/api/teams/${teamId}/members`)
        .set('Authorization', `Bearer ${authToken}`);

      const memberUserId = membersResponse.body.data.members.find(
        (m) => m.user.email === 'teammember@example.com'
      ).userId;

      const updateResponse = await request(app)
        .put(`/api/teams/${teamId}/members/${memberUserId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ role: 'viewer' });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.success).toBe(true);
      expect(updateResponse.data?.role || updateResponse.body.data?.role).toBe('viewer');
    });

    it('should remove member from team', async () => {
      const membersResponse = await request(app)
        .get(`/api/teams/${teamId}/members`)
        .set('Authorization', `Bearer ${authToken}`);

      const memberUserId = membersResponse.body.data.members.find(
        (m) => m.user.email === 'teammember@example.com'
      ).userId;

      const removeResponse = await request(app)
        .delete(`/api/teams/${teamId}/members/${memberUserId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(removeResponse.status).toBe(204);
    });
  });

  describe('Role-based Access Control', () => {
    let viewerToken;

    beforeEach(async () => {
      const loginResponse = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'teammember@example.com',
          password: 'Test@1234',
        });
      viewerToken = loginResponse.body.data.accessToken;
    });

    it('should not allow viewer to update member roles', async () => {
      const response = await request(app)
        .put(`/api/teams/${teamId}/members/some-user-id`)
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({ role: 'admin' });

      expect([401, 403, 404]).toContain(response.status);
    });

    it('should not allow non-members to access team', async () => {
      await request(app)
        .post('/api/auth/register')
        .send({
          email: 'outsider@example.com',
          password: 'Test@1234',
          name: 'Outsider',
        });

      const outsiderLogin = await request(app)
        .post('/api/auth/login')
        .send({
          email: 'outsider@example.com',
          password: 'Test@1234',
        });

      const outsiderToken = outsiderLogin.body.data.accessToken;

      const response = await request(app)
        .get(`/api/teams/${teamId}`)
        .set('Authorization', `Bearer ${outsiderToken}`);

      expect(response.status).toBe(403);
    });
  });
});
