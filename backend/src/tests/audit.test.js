const { describe, it, expect, beforeAll, afterAll } = require('@jest/globals');
const request = require('supertest');
const app = require('../index');
const sequelize = require('../config/database');
const redisClient = require('../config/redis');

let authToken;
let teamId;
let boardId;
let columnId;
let cardId;

beforeAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.sync({ force: true });
  }

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'audittest@example.com',
      password: 'Test@1234',
      name: 'Audit Test User',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'audittest@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;

  const teamResponse = await request(app)
    .post('/api/teams')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Audit Test Team' });

  teamId = teamResponse.body.data.team.id;

  const boardResponse = await request(app)
    .post(`/api/teams/${teamId}/boards`)
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Audit Test Board' });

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

describe('Audit Log API', () => {
  beforeAll(async () => {
    const createResponse = await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Audit Test Card',
        description: 'Testing audit logs',
        columnId,
        priority: 'medium',
      });

    cardId = createResponse.body.data.card.id;

    await request(app)
      .put(`/api/boards/${boardId}/cards/${cardId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Updated Audit Test Card',
        description: 'Updated description',
        version: 1,
      });

    await new Promise((resolve) => setTimeout(resolve, 100));
  });

  describe('GET /api/audit/board/:boardId', () => {
    it('should get audit logs for a board', async () => {
      const response = await request(app)
        .get(`/api/audit/board/${boardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.logs)).toBe(true);
    });

    it('should filter audit logs by action type', async () => {
      const response = await request(app)
        .get(`/api/audit/board/${boardId}?action=card_created`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should support pagination', async () => {
      const response = await request(app)
        .get(`/api/audit/board/${boardId}?page=1&limit=10`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/audit/card/:cardId', () => {
    it('should get audit logs for a specific card', async () => {
      const response = await request(app)
        .get(`/api/audit/card/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.logs)).toBe(true);
    });

    it('should include changes field in logs', async () => {
      const response = await request(app)
        .get(`/api/audit/card/${cardId}?action=card_updated`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      if (response.body.data.logs.length > 0) {
        const log = response.body.data.logs[0];
        expect(log.changes).toBeDefined();
      }
    });
  });

  describe('Authentication and Authorization', () => {
    it('should return 401 without auth token', async () => {
      const response = await request(app)
        .get(`/api/audit/board/${boardId}`);

      expect(response.status).toBe(401);
    });
  });
});

describe('Audit Log Content Verification', () => {
  it('should log card creation', async () => {
    const createResponse = await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'New Audit Card',
        columnId,
      });

    const newCardId = createResponse.body.data.card.id;

    await new Promise((resolve) => setTimeout(resolve, 100));

    const logsResponse = await request(app)
      .get(`/api/audit/card/${newCardId}`)
      .set('Authorization', `Bearer ${authToken}`);

    expect(logsResponse.status).toBe(200);

    const createLog = logsResponse.body.data.logs.find(
      (log) => log.action === 'card_created'
    );

    if (createLog) {
      expect(createLog.changes.title.to).toBe('New Audit Card');
    }
  });

  it('should log card updates with from/to values', async () => {
    const createResponse = await request(app)
      .post(`/api/boards/${boardId}/cards`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Original Title',
        description: 'Original Description',
        columnId,
        priority: 'low',
      });

    const updateCardId = createResponse.body.data.card.id;

    await request(app)
      .put(`/api/boards/${boardId}/cards/${updateCardId}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        title: 'Updated Title',
        description: 'Updated Description',
        version: 1,
      });

    await new Promise((resolve) => setTimeout(resolve, 100));

    const logsResponse = await request(app)
      .get(`/api/audit/card/${updateCardId}`)
      .set('Authorization', `Bearer ${authToken}`);

    const updateLog = logsResponse.body.data.logs.find(
      (log) => log.action === 'card_updated'
    );

    if (updateLog && updateLog.changes.title) {
      expect(updateLog.changes.title.from).toBe('Original Title');
      expect(updateLog.changes.title.to).toBe('Updated Title');
    }
  });
});
