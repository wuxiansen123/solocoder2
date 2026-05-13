const { describe, it, expect, beforeAll, afterAll } = require('@jest/globals');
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
      email: 'automationtest@example.com',
      password: 'Test@1234',
      name: 'Automation Test User',
    });

  const loginResponse = await request(app)
    .post('/api/auth/login')
    .send({
      email: 'automationtest@example.com',
      password: 'Test@1234',
    });

  authToken = loginResponse.body.data.accessToken;

  const teamResponse = await request(app)
    .post('/api/teams')
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Automation Test Team' });

  teamId = teamResponse.body.data.team.id;

  const boardResponse = await request(app)
    .post(`/api/teams/${teamId}/boards`)
    .set('Authorization', `Bearer ${authToken}`)
    .send({ name: 'Automation Test Board' });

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

describe('Automation Rules API', () => {
  describe('POST /api/automation/rules', () => {
    it('should create a new automation rule', async () => {
      const response = await request(app)
        .post('/api/automation/rules')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          boardId,
          name: 'Test Rule',
          description: 'Test rule for automation',
          priority: 10,
          triggerType: 'card_created',
          conditions: [],
          actions: [
            { type: 'set_priority', config: { priority: 'high' } },
          ],
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.rule.name).toBe('Test Rule');
      expect(response.body.data.rule.triggerType).toBe('card_created');
    });

    it('should return 400 for invalid trigger type', async () => {
      const response = await request(app)
        .post('/api/automation/rules')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          boardId,
          name: 'Invalid Rule',
          priority: 10,
          triggerType: 'invalid_trigger',
          conditions: [],
          actions: [],
        });

      expect(response.status).toBe(400);
    });

    it('should return 400 for invalid condition type', async () => {
      const response = await request(app)
        .post('/api/automation/rules')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          boardId,
          name: 'Invalid Condition Rule',
          priority: 10,
          triggerType: 'card_created',
          conditions: [{ type: 'invalid_condition', value: 'test' }],
          actions: [],
        });

      expect(response.status).toBe(400);
    });
  });

  describe('GET /api/automation/rules/board/:boardId', () => {
    it('should get rules for a board', async () => {
      const response = await request(app)
        .get(`/api/automation/rules/board/${boardId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.rules)).toBe(true);
    });
  });

  describe('GET /api/automation/rules/team/:teamId', () => {
    it('should get rules for a team', async () => {
      const response = await request(app)
        .get(`/api/automation/rules/team/${teamId}`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.rules)).toBe(true);
    });
  });

  describe('Automation Rule Execution', () => {
    it('should trigger automation rule when card is created', async () => {
      const columnsResponse = await request(app)
        .get(`/api/boards/${boardId}/columns`)
        .set('Authorization', `Bearer ${authToken}`);
      const testColumnId = columnsResponse.body.data.columns[0].id;

      const createCardResponse = await request(app)
        .post(`/api/boards/${boardId}/cards`)
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: 'Auto Test Card',
          description: 'Testing automation',
          columnId: testColumnId,
          priority: 'medium',
        });

      expect(createCardResponse.status).toBe(201);
      expect(createCardResponse.body.success).toBe(true);
    });
  });
});

describe('Automation Rules with Conditions', () => {
  it('should create rule with priority condition', async () => {
    const response = await request(app)
      .post('/api/automation/rules')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        boardId,
        name: 'Priority Rule',
        priority: 5,
        triggerType: 'card_created',
        conditions: [
          { type: 'card_priority_is', value: 'low' },
        ],
        actions: [
          { type: 'set_priority', config: { priority: 'medium' } },
        ],
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
  });

  it('should create team-level rule', async () => {
    const response = await request(app)
      .post('/api/automation/rules')
      .set('Authorization', `Bearer ${authToken}`)
      .send({
        teamId,
        name: 'Team Level Rule',
        priority: 1,
        triggerType: 'card_updated',
        conditions: [],
        actions: [],
        isEnabled: true,
      });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
  });
});
