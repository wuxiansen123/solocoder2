const { expect } = require('chai');
const sinon = require('sinon');

describe('WorkflowService', () => {
  let WorkflowService;
  let mockModels;
  let mockCacheClient;

  beforeEach(() => {
    mockCacheClient = {
      get: sinon.stub(),
      set: sinon.stub(),
      del: sinon.stub()
    };

    mockModels = {
      WorkflowConfig: {
        findOne: sinon.stub(),
        findAndCountAll: sinon.stub(),
        create: sinon.stub(),
        destroy: sinon.stub()
      },
      WorkflowState: {
        create: sinon.stub()
      },
      WorkflowTransition: {
        create: sinon.stub()
      },
      WorkflowPermission: {
        create: sinon.stub()
      },
      WorkflowCondition: {
        create: sinon.stub()
      },
      WorkflowAction: {
        create: sinon.stub()
      },
      WorkflowVersion: {
        create: sinon.stub(),
        findOne: sinon.stub()
      },
      WorkflowInstance: {
        findOne: sinon.stub(),
        create: sinon.stub()
      },
      WorkflowInstanceHistory: {
        create: sinon.stub()
      },
      Task: {
        findByPk: sinon.stub(),
        findAll: sinon.stub(),
        save: sinon.stub()
      },
      User: {
        findByPk: sinon.stub()
      },
      ProjectMember: {
        findOne: sinon.stub()
      },
      TaskDependency: {}
    };

    delete require.cache[require.resolve('../src/services/workflowService')];
    delete require.cache[require.resolve('../src/models')];
    delete require.cache[require.resolve('../src/config/redis')];
    delete require.cache[require.resolve('../src/config/rabbitmq')];
    delete require.cache[require.resolve('../src/config/database')];

    require.cache[require.resolve('../src/models')] = {
      exports: mockModels
    };
    require.cache[require.resolve('../src/config/redis')] = {
      exports: { cacheClient: mockCacheClient }
    };
    require.cache[require.resolve('../src/config/rabbitmq')] = {
      exports: {
        publishNotification: sinon.stub(),
        publishActivity: sinon.stub(),
        publishTaskEvent: sinon.stub()
      }
    };
    require.cache[require.resolve('../src/config/database')] = {
      exports: {
        sequelize: {
          transaction: sinon.stub().resolves({
            commit: sinon.stub().resolves(),
            rollback: sinon.stub().resolves()
          })
        }
      }
    };

    WorkflowService = require('../src/services/workflowService');
  });

  describe('calculateProjectStatistics', () => {
    it('should calculate correct statistics for a project with tasks', () => {
      const mockProject = {
        id: 1,
        name: 'Test Project',
        start_date: new Date('2024-01-01'),
        end_date: new Date('2024-12-31')
      };

      const mockTasks = [
        { id: 1, status: 'completed', progress: 100, estimated_hours: 8, actual_hours: 8, assignee_id: 1 },
        { id: 2, status: 'in_progress', progress: 50, estimated_hours: 16, actual_hours: 8, assignee_id: 1 },
        { id: 3, status: 'pending', progress: 0, estimated_hours: 8, actual_hours: 0, assignee_id: 2 }
      ];

      const ReportService = require('../src/services/reportService');
      const stats = ReportService.calculateProjectStatistics(mockProject, mockTasks);

      expect(stats.summary.totalTasks).to.equal(3);
      expect(stats.summary.completedTasks).to.equal(1);
      expect(stats.summary.inProgressTasks).to.equal(1);
      expect(stats.summary.pendingTasks).to.equal(1);
      expect(stats.rates.completionRate).to.equal(33);
    });

    it('should handle empty task list', () => {
      const mockProject = { id: 1, name: 'Empty Project' };
      const ReportService = require('../src/services/reportService');
      const stats = ReportService.calculateProjectStatistics(mockProject, []);

      expect(stats.summary.totalTasks).to.equal(0);
      expect(stats.rates.completionRate).to.equal(0);
    });
  });

  describe('calculateMemberLoad', () => {
    it('should calculate member load distribution', () => {
      const mockTasks = [
        { id: 1, assignee_id: 1, status: 'completed', estimated_hours: 8, actual_hours: 8, assignee: { name: 'User1' } },
        { id: 2, assignee_id: 1, status: 'in_progress', estimated_hours: 8, actual_hours: 4, assignee: { name: 'User1' } },
        { id: 3, assignee_id: 2, status: 'pending', estimated_hours: 16, actual_hours: 0, assignee: { name: 'User2' } }
      ];

      const ReportService = require('../src/services/reportService');
      const memberLoad = ReportService.calculateMemberLoad(mockTasks);

      expect(memberLoad.length).to.equal(2);
      expect(memberLoad[0].totalTasks).to.equal(2);
    });
  });

  describe('calculateProgressDistribution', () => {
    it('should distribute tasks by progress ranges', () => {
      const mockTasks = [
        { progress: 0 },
        { progress: 25 },
        { progress: 50 },
        { progress: 75 },
        { progress: 100 },
        { progress: 100 }
      ];

      const ReportService = require('../src/services/reportService');
      const distribution = ReportService.calculateProgressDistribution(mockTasks);

      expect(distribution.find(r => r.label === '0-20%').count).to.equal(1);
      expect(distribution.find(r => r.label === '100%').count).to.equal(2);
    });
  });

  describe('getHealthLevel', () => {
    it('should return correct health level based on score', () => {
      const ReportService = require('../src/services/reportService');

      expect(ReportService.getHealthLevel(90)).to.equal('excellent');
      expect(ReportService.getHealthLevel(75)).to.equal('good');
      expect(ReportService.getHealthLevel(60)).to.equal('fair');
      expect(ReportService.getHealthLevel(40)).to.equal('poor');
      expect(ReportService.getHealthLevel(20)).to.equal('critical');
    });
  });

  describe('CriticalPathService - calculateTaskDuration', () => {
    it('should calculate duration from estimated hours', () => {
      const CriticalPathService = require('../src/services/criticalPathService');

      const task1 = { estimated_hours: 8 };
      const task2 = { estimated_hours: 16 };
      const task3 = { estimated_hours: 24 };

      expect(CriticalPathService.calculateTaskDuration(task1)).to.equal(1);
      expect(CriticalPathService.calculateTaskDuration(task2)).to.equal(2);
      expect(CriticalPathService.calculateTaskDuration(task3)).to.equal(3);
    });

    it('should calculate duration from dates when estimated hours not available', () => {
      const CriticalPathService = require('../src/services/criticalPathService');

      const task = {
        estimated_hours: null,
        start_date: new Date('2024-01-01'),
        due_date: new Date('2024-01-05')
      };

      expect(CriticalPathService.calculateTaskDuration(task)).to.equal(4);
    });

    it('should return 1 day duration when no data available', () => {
      const CriticalPathService = require('../src/services/criticalPathService');
      expect(CriticalPathService.calculateTaskDuration({})).to.equal(1);
    });
  });

  describe('PermissionService - calculateTaskPermissions', () => {
    it('should give admin full permissions', () => {
      const PermissionService = require('../src/services/permissionService');

      const mockTask = { id: 1, creator_id: 2, assignee_id: 3 };
      const mockUser = { id: 1, role: 'admin' };

      const permissions = PermissionService.calculateTaskPermissions(mockTask, mockUser, null);

      expect(permissions.view).to.be.true;
      expect(permissions.edit).to.be.true;
      expect(permissions.change_status).to.be.true;
      expect(permissions.delete).to.be.true;
      expect(permissions.role).to.equal('admin');
    });

    it('should give creator full permissions', () => {
      const PermissionService = require('../src/services/permissionService');

      const mockTask = { id: 1, creator_id: 1, assignee_id: 2 };
      const mockUser = { id: 1, role: 'member' };

      const permissions = PermissionService.calculateTaskPermissions(mockTask, mockUser, null);

      expect(permissions.view).to.be.true;
      expect(permissions.edit).to.be.true;
      expect(permissions.change_status).to.be.true;
      expect(permissions.delete).to.be.true;
      expect(permissions.permissionType).to.equal('creator');
    });

    it('should give assignee view and change_status permissions', () => {
      const PermissionService = require('../src/services/permissionService');

      const mockTask = { id: 1, creator_id: 1, assignee_id: 2 };
      const mockUser = { id: 2, role: 'member' };

      const permissions = PermissionService.calculateTaskPermissions(mockTask, mockUser, null);

      expect(permissions.view).to.be.true;
      expect(permissions.edit).to.be.false;
      expect(permissions.change_status).to.be.true;
      expect(permissions.delete).to.be.false;
      expect(permissions.permissionType).to.equal('assignee');
    });

    it('should give project manager full permissions', () => {
      const PermissionService = require('../src/services/permissionService');

      const mockTask = { id: 1, creator_id: 1, assignee_id: 2 };
      const mockUser = { id: 3, role: 'member' };
      const mockProjectMember = { role: 'manager' };

      const permissions = PermissionService.calculateTaskPermissions(mockTask, mockUser, mockProjectMember);

      expect(permissions.view).to.be.true;
      expect(permissions.edit).to.be.true;
      expect(permissions.change_status).to.be.true;
      expect(permissions.delete).to.be.true;
      expect(permissions.role).to.equal('project_manager');
    });
  });

  describe('ReportService - formatStatus', () => {
    it('should format status to Chinese', () => {
      const ReportService = require('../src/services/reportService');

      expect(ReportService.formatStatus('pending')).to.equal('待处理');
      expect(ReportService.formatStatus('in_progress')).to.equal('进行中');
      expect(ReportService.formatStatus('completed')).to.equal('已完成');
      expect(ReportService.formatStatus('unknown')).to.equal('unknown');
    });
  });

  describe('ReportService - formatPriority', () => {
    it('should format priority to Chinese', () => {
      const ReportService = require('../src/services/reportService');

      expect(ReportService.formatPriority('low')).to.equal('低');
      expect(ReportService.formatPriority('medium')).to.equal('中');
      expect(ReportService.formatPriority('high')).to.equal('高');
      expect(ReportService.formatPriority('urgent')).to.equal('紧急');
    });
  });

  describe('ReportService - escapeXml', () => {
    it('should escape special XML characters', () => {
      const ReportService = require('../src/services/reportService');

      expect(ReportService.escapeXml('Test & Value')).to.equal('Test &amp; Value');
      expect(ReportService.escapeXml('<tag>')).to.equal('&lt;tag&gt;');
      expect(ReportService.escapeXml('"quote"')).to.equal('&quot;quote&quot;');
    });
  });
});
