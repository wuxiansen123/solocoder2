const { expect } = require('chai');
const sinon = require('sinon');
const { Task, Milestone, ProjectMember } = require('../src/models');
const progressService = require('../src/services/progressService');

describe('ProgressService', () => {
  let sandbox;
  const mockUserId = '11111111-1111-1111-1111-111111111111';
  const mockProjectId = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('getProjectProgress', () => {
    it('应该计算项目进度', async () => {
      const mockTasks = [
        { id: 't1', status: 'completed', estimated_hours: 8, actual_hours: 8, due_date: new Date('2024-12-31') },
        { id: 't2', status: 'in_progress', estimated_hours: 16, actual_hours: 8, due_date: new Date('2025-01-15') },
        { id: 't3', status: 'pending', estimated_hours: 8, actual_hours: 0, due_date: new Date('2025-01-30') }
      ];

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(Task, 'findAll').resolves(mockTasks);

      const result = await progressService.getProjectProgress(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result.totalTasks).to.equal(3);
      expect(result.completedTasks).to.equal(1);
      expect(result.totalEstimatedHours).to.equal(32);
      expect(result.completionRate).to.equal(50);
    });
  });

  describe('getTaskCompletionStats', () => {
    it('应该返回任务完成统计', async () => {
      const mockTasks = [
        { status: 'completed', priority: 'high', createdAt: new Date('2024-12-01') },
        { status: 'completed', priority: 'medium', createdAt: new Date('2024-12-02') },
        { status: 'in_progress', priority: 'low', createdAt: new Date('2024-12-03') },
        { status: 'pending', priority: 'high', createdAt: new Date('2024-12-04') }
      ];

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(Task, 'findAll').resolves(mockTasks);

      const result = await progressService.getTaskCompletionStats(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result.totalTasks).to.equal(4);
      expect(result.completedTasks).to.equal(2);
      expect(result.completionRate).to.equal(50);
      expect(result.byPriority.high.total).to.equal(2);
      expect(result.byPriority.high.completed).to.equal(1);
    });
  });

  describe('getGanttData', () => {
    it('应该返回甘特图数据', async () => {
      const mockTasks = [
        {
          id: 't1',
          name: '任务1',
          status: 'in_progress',
          priority: 'high',
          start_date: new Date('2024-12-01'),
          due_date: new Date('2024-12-10'),
          progress: 50,
          parent_id: null,
          project_id: mockProjectId,
          assignee: { id: 'u1', username: 'user1' },
          dependencies: []
        }
      ];

      const mockMilestones = [
        {
          id: 'm1',
          name: '里程碑1',
          target_date: new Date('2024-12-15'),
          status: 'pending',
          description: '第一个里程碑'
        }
      ];

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(Task, 'findAll').resolves(mockTasks);
      sandbox.stub(Milestone, 'findAll').resolves(mockMilestones);

      const result = await progressService.getGanttData(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result.tasks).to.be.an('array');
      expect(result.tasks.length).to.equal(1);
      expect(result.milestones).to.be.an('array');
      expect(result.milestones.length).to.equal(1);
    });
  });

  describe('getProjectTimeline', () => {
    it('应该返回项目时间线', async () => {
      const mockTasks = [
        {
          id: 't1',
          name: '任务1',
          status: 'completed',
          start_date: new Date('2024-12-01'),
          due_date: new Date('2024-12-10'),
          completed_at: new Date('2024-12-09'),
          assignee: { id: 'u1', username: 'user1' }
        }
      ];

      const mockMilestones = [
        {
          id: 'm1',
          name: '里程碑1',
          target_date: new Date('2024-12-15'),
          status: 'completed',
          completed_at: new Date('2024-12-14')
        }
      ];

      sandbox.stub(ProjectMember, 'findOne').resolves({ id: 'pm-1' });
      sandbox.stub(Task, 'findAll').resolves(mockTasks);
      sandbox.stub(Milestone, 'findAll').resolves(mockMilestones);

      const result = await progressService.getProjectTimeline(mockProjectId, mockUserId);

      expect(result).to.exist;
      expect(result).to.be.an('array');
      expect(result.length).to.equal(2);
    });
  });
});
