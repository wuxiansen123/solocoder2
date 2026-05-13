const { describe, it, expect, beforeEach, afterAll } = require('@jest/globals');
const request = require('supertest');
const app = require('../index');
const sequelize = require('../config/database');
const redisClient = require('../config/redis');

let authToken;
let teamId;
let boardId;

beforeAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.sync({ force: true });
  }

  await request(app)
    .post('/api/auth/register')
    .send({
      email: 'boardtest@example.com',
      password: 'Test@1234',
      name: 'Board Test User',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'boardtest@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;

  const teamResponse = await request(app)
    .post('/api/teams')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Test Team' });

  teamId = teamResponse.body.data.team.id;
});

afterAll(async () => {
  if (process.env.NODE_ENV === 'test') {
    await sequelize.close();
    if (redisClient.isOpen) {
      await redisClient.quit();
    }
  }
});

describe('Board API', () => {
  describe('POST /api/teams/:teamId/boards', () => {
    it('should create a new board with default columns', async () => {
      const response = await request(app)
        .post(`/api/teams/${teamId}/boards`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: 'Test Board' });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.board.name).toBe('Test Board');
      expect(response.body.data.columns.length).toBe(4);

      boardId = response.body.data.board.id;
    });

    it('should return 401 without auth token', async () => {
      const response = await request(app)
        .post(`/api/teams/${teamId}/boards`)
        .send({ name: 'Test Board' });

      expect(response.status).toBe(401);
    });
  });

  describe('GET /api/teams/:teamId/boards', () => {
    it('should list boards for team', async () => {
      const response = await request(app)
        .get(`/api/teams/${teamId}/boards`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.boards.length).toBeGreaterThan(0);
    });
  });

  describe('GET /api/boards/:boardId', () => {
    it('should get board details', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.board.id).toBe(boardId);
    });
  });

  describe('GET /api/boards/:boardId/columns', () => {
    it('should get board columns', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}/columns`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.columns.length).toBe(4);
    });
  });
});

describe('Card API', () => {
  let columnId;
  let cardId;

  beforeEach(async () => {
    const columnsResponse = await request(app)
      .get(`/api/boards/${boardId}/columns`)
      .set('Authorization', `Bearer ${authToken}`);

    columnId = columnsResponse.body.data.columns[0].id;
  });

  describe('POST /api/boards/:boardId/cards', () => {
    it('should create a new card', async () => {
      const response = await request(app)
        .post(`/api/boards/${boardId}/cards`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Test Card',
          description: 'Test description',
          columnId,
          priority: 'medium',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.card.title).toBe('Test Card');
      expect(response.body.data.card.version).toBe(1);

      cardId = response.body.data.card.id;
    });
  });

  describe('GET /api/boards/:boardId/cards', () => {
    it('should list cards with filters', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}/cards`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.cards.length).toBeGreaterThan(0);
    });

    it('should search cards by title', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}/cards?search=Test`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it('should filter cards by priority', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}/cards?priority=medium,high`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });
  });

  describe('GET /api/boards/:boardId/cards/:cardId', () => {
    it('should get card details', async () => {
      const response = await request(app)
        .get(`/api/boards/${boardId}/cards/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.card.id).toBe(cardId);
    });
  });

  describe('PUT /api/boards/:boardId/cards/:cardId', () => {
    it('should update card with optimistic lock', async () => {
      const getResponse = await request(app)
        .get(`/api/boards/${boardId}/cards/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      const currentVersion = getResponse.body.data.card.version;

      const updateResponse = await request(app)
        .put(`/api/boards/${boardId}/cards/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Updated Card',
          version: currentVersion,
        });

      expect(updateResponse.status).toBe(200);
      expect(updateResponse.body.success).toBe(true);
      expect(updateResponse.body.data.card.title).toBe('Updated Card');
      expect(updateResponse.body.data.card.version).toBe(currentVersion + 1);
    });

    it('should return 409 for version conflict', async () => {
      const updateResponse = await request(app)
        .put(`/api/boards/${boardId}/cards/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Conflict Card',
          version: 1,
        });

      expect(updateResponse.status).toBe(409);
      expect(updateResponse.body.success).toBe(false);
      expect(updateResponse.body.error).toContain('冲突');
    });
  });

  describe('POST /api/boards/:boardId/cards/:cardId/move', () => {
    it('should move card to another column', async () => {
      const columnsResponse = await request(app)
        .get(`/api/boards/${boardId}/columns`)
        .set('Authorization', `Bearer ${authToken}`);

      const newColumnId = columnsResponse.body.data.columns[1].id;

      const response = await request(app)
        .post(`/api/boards/${boardId}/cards/${cardId}/move`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({ columnId: newColumnId });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.card.columnId).toBe(newColumnId);
    });
  });

  describe('DELETE /api/boards/:boardId/cards/:cardId', () => {
    it('should delete a card', async () => {
      const response = await request(app)
        .delete(`/api/boards/${boardId}/cards/${cardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(204);
    });
  });
});
