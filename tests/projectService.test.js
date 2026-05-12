const { expect } = require('chai');
const sinon = require('sinon');
const { Project, ProjectMember, User, Team } = require('../src/models');
const projectService = require('../src/services/projectService');
const { cacheClient } = require('../src/config/redis');
const { publishProjectEvent, publishActivity } = require('../src/config/rabbitmq');

describe('ProjectService', () => {
  let sandbox;
  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockOrgId = '22222222-2222-2222-2222-222222222222';
  const mockProjectId = '33333333-3333-3333-3333-333333333333';

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('createProject', () => {
    it('应该创建一个新项目并设置创建者为所有者', async () => {
      const mockProjectData = {
        name: '测试项目',
        description: '测试项目描述',
        start_date: '2024-01-01',
        end_date: '2024-12-31',
        priority: 'high'
      };

      const mockTransaction = {
        commit: sinon.stub(),
        rollback: sinon.stub()
      };

      sandbox.stub(require('../src/models'), 'sequelize').value({
        transaction: async (fn) => {
          return fn(mockTransaction);
        }
      });

      const mockProject = {
        id: mockProjectId,
        ...mockProjectData,
        toJSON: () => ({ id: mockProjectId, ...mockProjectData })
      };

      sandbox.stub(Project, 'create').resolves(mockProject);
      sandbox.stub(ProjectMember, 'create').resolves({ id: 'pm-1' });
      sandbox.stub(require('../src/models').ProjectActivity, 'create').resolves({ id: 'pa-1' });
      sandbox.stub(cacheClient, 'del').resolves(true);
      sandbox.stub(publishProjectEvent, 'resolves');
      sandbox.stub(publishActivity, 'resolves');

      const result = await projectService.createProject(mockProjectData, mockUserId, mockOrgId);

      expect(result).to.exist;
      expect(result.id).to.equal(mockProjectId);
      expect(result.name).to.equal('测试项目');
      sinon.assert.calledOnce(Project.create);
    });
  });

  describe('getProjects', () => {
    it('应该获取用户参与的项目列表', async () => {
      const mockProjects = [
        {
          id: mockProjectId,
          name: '测试项目1',
          status: 'in_progress',
          toJSON: () => ({ id: mockProjectId, name: '测试项目1' }),
          creator: { id: mockUserId, name: '测试用户' },
          team: null
        }
      ];

      sandbox.stub(cacheClient, 'get').resolves(null);
      sandbox.stub(cacheClient, 'set').resolves(true);
      sandbox.stub(ProjectMember, 'findAll').resolves([{ project_id: mockProjectId }]);
      sandbox.stub(Project, 'findAndCountAll').resolves({
        count: 1,
        rows: mockProjects
      });

      const result = await projectService.getProjects(mockUserId, mockOrgId, { page: 1, limit: 10 });

      expect(result).to.exist;
      expect(result.projects).to.be.an('array');
      expect(result.projects.length).to.equal(1);
      expect(result.pagination.total).to.equal(1);
    });
  });

  describe('getProjectById', () => {
    it('应该获取项目详情（用户是成员）', async () => {
      const mockProject = {
        id: mockProjectId,
        name: '测试项目',
        toJSON: () => ({ id: mockProjectId, name: '测试项目' }),
        creator: { id: mockUserId, name: '测试用户' },
        team: null,
        members: [],
        milestones: []
      };

      sandbox.stub(cacheClient, 'get').resolves(null);
      sandbox.stub(cacheClient, 'set').resolves(true);
      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(Project, 'findByPk').resolves(mockProject);

      const result = await projectService.getProjectById(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result.id).to.equal(mockProjectId);
      expect(result.name).to.equal('测试项目');
    });

    it('用户不是项目成员时应该抛出错误', async () => {
      sandbox.stub(ProjectMember, 'findOne').resolves(null);

      try {
        await projectService.getProjectById(mockProjectId, mockUserId);
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(403);
        expect(error.code).to.equal('FORBIDDEN');
      }
    });
  });

  describe('isProjectMember', () => {
    it('用户是成员时应该返回true', async () => {
      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });

      const result = await projectService.isProjectMember(mockProjectId, mockUserId);

      expect(result).to.be.true;
    });

    it('用户不是成员时应该返回false', async () => {
      sandbox.stub(ProjectMember, 'findOne').resolves(null);

      const result = await projectService.isProjectMember(mockProjectId, mockUserId);

      expect(result).to.be.false;
    });
  });

  describe('addProjectMember', () => {
    it('应该添加新成员到项目', async () => {
      const newMemberId = '44444444-4444-4444-4444-444444444444';

      sandbox.stub(ProjectMember, 'findOne').onFirstCall().resolves({ id: 'pm-1', role: 'owner' });
      sandbox.stub(ProjectMember, 'findOne').onSecondCall().resolves(null);
      sandbox.stub(ProjectMember, 'create').resolves({ id: 'pm-2', role: 'member' });
      sandbox.stub(cacheClient, 'del').resolves(true);

      const result = await projectService.addProjectMember(mockProjectId, mockUserId, newMemberId, 'member');

      expect(result).to.exist;
      expect(result.role).to.equal('member');
    });

    it('成员已存在时应该抛出错误', async () => {
      const existingMemberId = '55555555-5555-5555-5555-555555555555';

      sandbox.stub(ProjectMember, 'findOne').onFirstCall().resolves({ id: 'pm-1', role: 'owner' });
      sandbox.stub(ProjectMember, 'findOne').onSecondCall().resolves({ id: 'pm-2' });

      try {
        await projectService.addProjectMember(mockProjectId, mockUserId, existingMemberId);
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(409);
        expect(error.code).to.equal('ALREADY_MEMBER');
      }
    });
  });

  describe('getProjectStats', () => {
    it('应该返回正确的项目统计数据', async () => {
      const mockTasks = [
        { status: 'completed' },
        { status: 'in_progress' },
        { status: 'pending' },
        { status: 'reviewing' },
        { status: 'cancelled' }
      ];

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(require('../src/models').Task, 'findAll').resolves(mockTasks);
      sandbox.stub(require('../src/models').Milestone, 'count').onFirstCall().resolves(3);
      sandbox.stub(require('../src/models').Milestone, 'count').onSecondCall().resolves(2);
      sandbox.stub(ProjectMember, 'count').resolves(5);

      const result = await projectService.getProjectStats(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result.totalTasks).to.equal(5);
      expect(result.completedTasks).to.equal(1);
      expect(result.inProgressTasks).to.equal(1);
      expect(result.completionRate).to.equal(20);
      expect(result.milestones).to.equal(3);
      expect(result.completedMilestones).to.equal(2);
      expect(result.members).to.equal(5);
    });
  });
});
