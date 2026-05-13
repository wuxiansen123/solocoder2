const { describe, it, expect, beforeAll, afterAll, beforeEach } = require('@jest/globals');
const request = require('supertest');
const app = require('../index');
const sequelize = require('../config/database');
const redisClient = require('../config/redis');

let authToken;
let teamId;
let boardId;
let columnId;

beforeAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.sync({ force: true });
  }

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'searchtest@example.com',
      password: 'Test@1234',
      name: 'Search Test User',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'searchtest@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;

  const teamResponse = await request(app)
    .post('/api/teams')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Search Test Team' });

  teamId = teamResponse.body.data.team.id;

  const boardResponse = await request(app)
    .post(`/api/teams/${teamId}/boards`)
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Search Test Board' });

  boardId = boardResponse.body.data.board.id;

  const columnsResponse = await request(app)
    .get(`/api/boards/${boardId}/columns`)
    .set('Authorization', `Bearer ${authToken}`);

  columnId = columnsResponse.body.data.columns[0].id;
});

afterAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.close();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  }
});

describe('Search API', () => {
  beforeEach(async () => {
    await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Project Meeting Notes',
        description: 'Discussed project timeline and milestones',
        columnId,
        priority: 'high',
      });

    await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Design Review',
        description: 'UI/UX design review meeting',
        columnId,
        priority: 'medium',
      });

    await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Bug Fix Task',
        description: 'Fix authentication bug',
        columnId,
        priority: 'urgent',
      });
  });

  describe('GET /api/search/cards', () => {
    it('should search cards by title keyword', async () => {
      const response = await request(app)
        .get(`/api/search/cards?boardId=${boardId}&q=meeting`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.cards)).toBe(true);
    });

    it('should search cards by description keyword', async () => {
      const response = await request(app)
        .get(`/api/search/cards?boardId=${boardId}&q=authentication`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should return empty array for no matches', async () => {
      const response = await request(app)
        .get(`/api/search/cards?boardId=${boardId}&q=nonexistentkeyword12345`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.cards.length).toBe(0);
    });

    it('should require boardId parameter', async () => {
      const response = await request(app)
        .get('/api/search/cards?q=test')
        .set('Authorization', `Bearer ${authToken}`);

      expect([400, 404]).toContain(response.status);
    });
  });

  describe('GET /api/search/suggestions', () => {
    it('should get search suggestions', async () => {
      const response = await request(app)
        .get(`/api/search/suggestions?boardId=${boardId}&q=pro`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.suggestions)).toBe(true);
    });
  });

  describe('GET /api/search/history', () => {
    it('should get search history', async () => {
      const response = await request(app)
        .get('/api/search/history')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.history)).toBe(true);
    });
  });

  describe('DELETE /api/search/history', () => {
    it('should clear search history', async () => {
      const response = await request(app)
        .delete('/api/search/history')
        .set('Authorization', `Bearer ${authToken}`);

      expect([200, 204]).toContain(response.status);
    });
  });
});
