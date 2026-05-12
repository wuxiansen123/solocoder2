const { Op } = require('sequelize');
const { Team, TeamMember, User, Department, cacheClient } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const teamService = {
  async createTeam(teamData, organizationId) {
    const { name, description, department_id, settings } = teamData;

    const team = await Team.create({
      organization_id: organizationId,
      department_id,
      name,
      description,
      settings: settings || {}
    });

    logger.info(`团队创建成功: ${name}, ID: ${team.id}`);
    return this.formatTeam(team);
  },

  async getTeams(organizationId, options = {}) {
    const { page = 1, limit = 50, departmentId, search, includeMembers = false } = options;
    
    const offset = (page - 1) * limit;
    const where = { organization_id: organizationId, deleted_at: null };

    if (departmentId) {
      where.department_id = departmentId;
    }
    if (search) {
      where.name = { [Op.iLike]: `%${search}%` };
    }

    const includeOptions = [{ 
      model: Department, 
      as: 'department', 
      attributes: ['id', 'name'] 
    }];

    if (includeMembers) {
      includeOptions.push({
        model: TeamMember,
        as: 'members',
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url', 'role'] }]
      });
    }

    const { count, rows } = await Team.findAndCountAll({
      where,
      include: includeOptions,
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      teams: rows.map(t => this.formatTeam(t, includeMembers)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getTeamById(teamId, organizationId, includeMembers = true) {
    const includeOptions = [{ 
      model: Department, 
      as: 'department', 
      attributes: ['id', 'name'] 
    }];

    if (includeMembers) {
      includeOptions.push({
        model: TeamMember,
        as: 'members',
        include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url', 'role', 'position'] }]
      });
    }

    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null },
      include: includeOptions
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    return this.formatTeam(team, includeMembers);
  },

  async updateTeam(teamId, organizationId, updateData) {
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const allowedFields = ['name', 'description', 'department_id', 'is_active', 'settings'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    await team.update(filteredData);

    logger.info(`团队更新成功: ${teamId}`);
    return this.formatTeam(team);
  },

  async deleteTeam(teamId, organizationId) {
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const memberCount = await TeamMember.count({ where: { team_id: teamId } });
    if (memberCount > 0) {
      throw new AppError('请先移除团队成员再删除', 400, 'TEAM_HAS_MEMBERS');
    }

    await team.update({ deleted_at: new Date() });

    logger.info(`团队已删除: ${teamId}`);
    return { success: true };
  },

  async addTeamMember(teamId, organizationId, userId, role = 'member') {
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const existingMember = await TeamMember.findOne({
      where: { team_id: teamId, user_id: userId }
    });

    if (existingMember) {
      throw new AppError('该用户已是团队成员', 409, 'ALREADY_MEMBER');
    }

    const member = await TeamMember.create({
      team_id: teamId,
      user_id: userId,
      role
    });

    logger.info(`添加团队成员成功: teamId=${teamId}, userId=${userId}`);
    return member;
  },

  async removeTeamMember(teamId, organizationId, userId) {
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const member = await TeamMember.findOne({
      where: { team_id: teamId, user_id: userId }
    });

    if (!member) {
      throw new AppError('该用户不是团队成员', 404, 'NOT_A_MEMBER');
    }

    await member.destroy();

    logger.info(`移除团队成员成功: teamId=${teamId}, userId=${userId}`);
    return { success: true };
  },

  async updateMemberRole(teamId, organizationId, userId, newRole) {
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const member = await TeamMember.findOne({
      where: { team_id: teamId, user_id: userId }
    });

    if (!member) {
      throw new AppError('该用户不是团队成员', 404, 'NOT_A_MEMBER');
    }

    await member.update({ role: newRole });

    logger.info(`更新团队成员角色成功: teamId=${teamId}, userId=${userId}, role=${newRole}`);
    return member;
  },

  async getTeamMembers(teamId, organizationId, options = {}) {
    const { page = 1, limit = 50, role } = options;
    
    const team = await Team.findOne({
      where: { id: teamId, organization_id: organizationId, deleted_at: null }
    });

    if (!team) {
      throw new AppError('团队不存在', 404, 'TEAM_NOT_FOUND');
    }

    const offset = (page - 1) * limit;
    const where = { team_id: teamId };
    if (role) {
      where.role = role;
    }

    const { count, rows } = await TeamMember.findAndCountAll({
      where,
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url', 'role', 'position'] }],
      limit,
      offset,
      order: [['joined_at', 'ASC']]
    });

    return {
      members: rows.map(m => ({
        id: m.id,
        userId: m.user_id,
        role: m.role,
        joinedAt: m.joined_at,
        user: m.user ? {
          id: m.user.id,
          name: m.user.name,
          email: m.user.email,
          avatarUrl: m.user.avatar_url,
          systemRole: m.user.role,
          position: m.user.position
        } : null
      })),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  formatTeam(team, includeMembers = false) {
    const json = team.toJSON ? team.toJSON() : team;
    const formatted = {
      id: json.id,
      name: json.name,
      description: json.description,
      organizationId: json.organization_id,
      departmentId: json.department_id,
      isActive: json.is_active,
      settings: json.settings,
      createdAt: json.created_at,
      updatedAt: json.updated_at,
      department: json.department ? {
        id: json.department.id,
        name: json.department.name
      } : null
    };

    if (includeMembers && json.members) {
      formatted.members = json.members.map(m => ({
        id: m.id,
        userId: m.user_id,
        role: m.role,
        joinedAt: m.joined_at,
        user: m.user ? {
          id: m.user.id,
          name: m.user.name,
          email: m.user.email,
          avatarUrl: m.user.avatar_url,
          systemRole: m.user.role,
          position: m.user.position
        } : null
      }));
    }

    return formatted;
  }
};

module.exports = teamService;
