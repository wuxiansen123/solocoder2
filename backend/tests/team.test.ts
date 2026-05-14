import request from 'supertest';
import { app } from '../src/index';
import { User, Team, TeamMember } from '../src/models';
import { hashPassword } from '../src/services/jwtService';

describe('Team API', () => {
  let authToken: string;
  let userId: string;

  beforeEach(async () => {
    await TeamMember.destroy({ where: {}, force: true });
    await Team.destroy({ where: {}, force: true });
    await User.destroy({ where: {}, force: true });

    const passwordHash = await hashPassword('Test@123');
    const user = await User.create({
      email: 'test@example.com',
      password_hash: passwordHash,
      name: 'Test User',
    });
    userId = user.id;

    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'test@example.com',
      password: 'Test@123',
    });
    authToken = loginResponse.body.data.accessToken;
  });

  describe('POST /api/teams', () => {
    it('should create a new team', async () => {
      const response = await request(app)
        .post('/api/teams')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          name: 'Test Team',
          description: 'Test team description',
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.team.name).toBe('Test Team');
      expect(response.body.data.team.role).toBe('admin');
    });
  });

  describe('GET /api/teams/my', () => {
    it('should get all teams for user', async () => {
      const team = await Team.create({
        name: 'My Team',
        created_by: userId,
      });

      await TeamMember.create({
        team_id: team.id,
        user_id: userId,
        role: 'admin',
      });

      const response = await request(app)
        .get('/api/teams/my')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.teams).toHaveLength(1);
    });
  });

  describe('GET /api/teams/:teamId/members', () => {
    it('should get team members', async () => {
      const team = await Team.create({
        name: 'My Team',
        created_by: userId,
      });

      await TeamMember.create({
        team_id: team.id,
        user_id: userId,
        role: 'admin',
      });

      const response = await request(app)
        .get(`/api/teams/${team.id}/members`)
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.members).toHaveLength(1);
    });
  });
});
