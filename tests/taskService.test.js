const { expect } = require('chai');
const sinon = require('sinon');
const { Task, TaskDependency, TaskStatusHistory, ProjectMember } = require('../src/models');
const taskService = require('../src/services/taskService');
const { cacheClient } = require('../src/config/redis');
const { publishTaskEvent, publishActivity, publishNotification } = require('../src/config/rabbitmq');

describe('TaskService', () => {
  let sandbox;
  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockProjectId = '22222222-2222-2222-2222-222222222222';
  const mockTaskId = '33333333-3333-3333-3333-333333333333';
  const mockAssigneeId = '44444444-4444-4444-4444-444444444444';

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('createTask', () => {
    it('应该创建新任务', async () => {
      const mockTaskData = {
        name: '测试任务',
        description: '任务描述',
        project_id: mockProjectId,
        assignee_id: mockAssigneeId,
        priority: 'high',
        due_date: '2024-12-31'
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

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });

      const mockTask = {
        id: mockTaskId,
        ...mockTaskData,
        status: 'pending',
        toJSON: () => ({ id: mockTaskId, ...mockTaskData, status: 'pending' })
      };

      sandbox.stub(Task, 'create').resolves(mockTask);
      sandbox.stub(TaskStatusHistory, 'create').resolves({ id: 'ts-1' });
      sandbox.stub(cacheClient, 'del').resolves(true);
      sandbox.stub(publishTaskEvent, 'resolves');
      sandbox.stub(publishActivity, 'resolves');
      sandbox.stub(publishNotification, 'resolves');

      const result = await taskService.createTask(mockTaskData, mockUserId);

      expect(result).to.exist;
      expect(result.id).to.equal(mockTaskId);
      expect(result.name).to.equal('测试任务');
      expect(result.status).to.equal('pending');
    });
  });

  describe('getTasks', () => {
    it('应该获取任务列表', async () => {
      const mockTasks = [
        {
          id: mockTaskId,
          name: '测试任务',
          status: 'in_progress',
          toJSON: () => ({ id: mockTaskId, name: '测试任务' }),
          project: { id: mockProjectId, name: '测试项目' },
          assignee: { id: mockAssigneeId, name: '负责人' },
          parentTask: null,
          dependencies: []
        }
      ];

      sandbox.stub(ProjectMember, 'findAll').resolves([{ project_id: mockProjectId }]);
      sandbox.stub(Task, 'findAndCountAll').resolves({
        count: 1,
        rows: mockTasks
      });

      const result = await taskService.getTasks(mockUserId, { page: 1, limit: 10 });

      expect(result).to.exist;
      expect(result.tasks).to.be.an('array');
      expect(result.tasks.length).to.equal(1);
      expect(result.pagination.total).to.equal(1);
    });
  });

  describe('updateTaskStatus', () => {
    it('应该更新任务状态并记录历史', async () => {
      const mockTask = {
        id: mockTaskId,
        status: 'pending',
        name: '测试任务',
        assignee_id: mockAssigneeId,
        save: sinon.stub(),
        toJSON: () => ({ id: mockTaskId, status: 'in_progress' })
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

      sandbox.stub(Task, 'findByPk').resolves(mockTask);
      sandbox.stub(TaskDependency, 'findAll').resolves([]);
      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(TaskStatusHistory, 'create').resolves({ id: 'ts-1' });
      sandbox.stub(cacheClient, 'del').resolves(true);
      sandbox.stub(publishTaskEvent, 'resolves');
      sandbox.stub(publishActivity, 'resolves');
      sandbox.stub(publishNotification, 'resolves');

      const result = await taskService.updateTaskStatus(mockTaskId, 'in_progress', mockUserId, '开始处理任务');

      expect(result).to.exist;
      sinon.assert.calledOnce(mockTask.save);
    });

    it('存在未完成的依赖任务时应该阻止状态变更', async () => {
      const mockTask = {
        id: mockTaskId,
        status: 'pending',
        name: '测试任务',
        assignee_id: mockAssigneeId
      };

      const mockDependencies = [
        {
          depends_on: {
            id: 'dep-1',
            status: 'in_progress',
            name: '前置任务'
          }
        }
      ];

      sandbox.stub(Task, 'findByPk').resolves(mockTask);
      sandbox.stub(TaskDependency, 'findAll').resolves(mockDependencies);

      try {
        await taskService.updateTaskStatus(mockTaskId, 'completed', mockUserId, '完成任务');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(400);
        expect(error.code).to.equal('DEPENDENCIES_NOT_COMPLETED');
      }
    });
  });

  describe('addTaskDependency', () => {
    it('应该添加任务依赖', async () => {
      const dependencyTaskId = '55555555-5555-5555-5555-555555555555';

      sandbox.stub(Task, 'findByPk').resolves({ id: mockTaskId, project_id: mockProjectId });
      sandbox.stub(Task, 'findOne').resolves({ id: dependencyTaskId, project_id: mockProjectId });
      sandbox.stub(TaskDependency, 'findOne').resolves(null);
      sandbox.stub(taskService, 'checkCircularDependency').resolves(false);
      sandbox.stub(TaskDependency, 'create').resolves({
        id: 'td-1',
        task_id: mockTaskId,
        depends_on_id: dependencyTaskId
      });
      sandbox.stub(cacheClient, 'del').resolves(true);
      sandbox.stub(publishTaskEvent, 'resolves');

      const result = await taskService.addTaskDependency(mockTaskId, dependencyTaskId, mockUserId);

      expect(result).to.exist;
      expect(result.task_id).to.equal(mockTaskId);
    });

    it('检测到循环依赖时应该抛出错误', async () => {
      const dependencyTaskId = '55555555-5555-5555-5555-555555555555';

      sandbox.stub(Task, 'findByPk').resolves({ id: mockTaskId, project_id: mockProjectId });
      sandbox.stub(Task, 'findOne').resolves({ id: dependencyTaskId, project_id: mockProjectId });
      sandbox.stub(TaskDependency, 'findOne').resolves(null);
      sandbox.stub(taskService, 'checkCircularDependency').resolves(true);

      try {
        await taskService.addTaskDependency(mockTaskId, dependencyTaskId, mockUserId);
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.statusCode).to.equal(400);
        expect(error.code).to.equal('CIRCULAR_DEPENDENCY');
      }
    });
  });

  describe('checkCircularDependency', () => {
    it('不应该检测到循环依赖', async () => {
      const dependencyTaskId = '55555555-5555-5555-5555-555555555555';

      sandbox.stub(TaskDependency, 'findAll').resolves([]);

      const result = await taskService.checkCircularDependency(mockTaskId, dependencyTaskId);

      expect(result).to.be.false;
    });
  });

  describe('checkDependencies', () => {
    it('所有依赖任务都已完成时应该返回true', async () => {
      const mockDependencies = [
        { depends_on: { id: 'd1', status: 'completed', name: '任务1' } },
        { depends_on: { id: 'd2', status: 'completed', name: '任务2' } }
      ];

      sandbox.stub(TaskDependency, 'findAll').resolves(mockDependencies);

      const result = await taskService.checkDependencies(mockTaskId);

      expect(result).to.deep.equal({ canProceed: true, incompleteDependencies: [] });
    });

    it('存在未完成的依赖时应该返回false', async () => {
      const mockDependencies = [
        { depends_on: { id: 'd1', status: 'completed', name: '任务1' } },
        { depends_on: { id: 'd2', status: 'in_progress', name: '任务2' } }
      ];

      sandbox.stub(TaskDependency, 'findAll').resolves(mockDependencies);

      const result = await taskService.checkDependencies(mockTaskId);

      expect(result).to.deep.equal({
        canProceed: false,
        incompleteDependencies: [{ id: 'd2', name: '任务2', status: 'in_progress' }]
      });
    });
  });
});
