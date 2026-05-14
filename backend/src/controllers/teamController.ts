import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { Team, TeamMember, TeamInvitation, User, Document } from '../models';
import { v4 as uuidv4 } from 'uuid';

export const createTeam = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { name, description, avatar_url } = req.body;

    if (!name) {
      throw new AppError('Team name is required', 400);
    }

    const team = await Team.create({
      name,
      description,
      avatar_url,
      created_by: req.user.id,
    });

    await TeamMember.create({
      team_id: team.id,
      user_id: req.user.id,
      role: 'admin',
    });

    await Document.create({
      team_id: team.id,
      title: '首页',
      content: [{ id: uuidv4(), type: 'paragraph', text: '欢迎使用文档平台！' }],
      created_by: req.user.id,
    });

    res.status(201).json({
      success: true,
      data: {
        team: {
          id: team.id,
          name: team.name,
          description: team.description,
          avatar_url: team.avatar_url,
          role: 'admin',
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMyTeams = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const memberships = await TeamMember.findAll({
      where: { user_id: req.user.id },
      include: [
        {
          model: Team,
          as: 'Team',
          where: { deleted_at: null },
          attributes: ['id', 'name', 'description', 'avatar_url', 'created_at', 'updated_at'],
        },
      ],
    });

    const teams = memberships.map((m) => ({
      ...(m as any).Team.toJSON(),
      role: m.role,
    }));

    res.json({
      success: true,
      data: { teams },
    });
  } catch (error) {
    next(error);
  }
};

export const getTeam = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;

    const team = await Team.findOne({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new AppError('Team not found', 404);
    }

    const membership = req.user
      ? await TeamMember.findOne({
          where: { team_id: teamId, user_id: req.user.id },
        })
      : null;

    res.json({
      success: true,
      data: {
        team: {
          ...team.toJSON(),
          role: membership?.role || null,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateTeam = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;
    const { name, description, avatar_url } = req.body;

    const team = await Team.findOne({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new AppError('Team not found', 404);
    }

    await team.update({
      name: name || team.name,
      description: description !== undefined ? description : team.description,
      avatar_url: avatar_url !== undefined ? avatar_url : team.avatar_url,
    });

    res.json({
      success: true,
      data: { team },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteTeam = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;

    const team = await Team.findOne({
      where: { id: teamId, deleted_at: null },
    });

    if (!team) {
      throw new AppError('Team not found', 404);
    }

    await team.update({ deleted_at: new Date() });

    res.json({
      success: true,
      data: { message: 'Team deleted successfully' },
    });
  } catch (error) {
    next(error);
  }
};

export const getTeamMembers = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;

    const members = await TeamMember.findAll({
      where: { team_id: teamId },
      include: [
        {
          model: User,
          as: 'User',
          attributes: ['id', 'email', 'name', 'nickname', 'avatar_url'],
        },
      ],
    });

    res.json({
      success: true,
      data: {
        members: members.map((m) => ({
          ...(m as any).User.toJSON(),
          role: m.role,
          joined_at: m.joined_at,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const updateMemberRole = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, userId } = req.params;
    const { role } = req.body;

    if (!['admin', 'editor', 'viewer'].includes(role)) {
      throw new AppError('Invalid role', 400);
    }

    const member = await TeamMember.findOne({
      where: { team_id: teamId, user_id: userId },
    });

    if (!member) {
      throw new AppError('Member not found', 404);
    }

    await member.update({ role });

    res.json({
      success: true,
      data: { member },
    });
  } catch (error) {
    next(error);
  }
};

export const removeMember = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, userId } = req.params;

    if (req.user && userId === req.user.id) {
      throw new AppError('Cannot remove yourself from the team', 400);
    }

    const member = await TeamMember.findOne({
      where: { team_id: teamId, user_id: userId },
    });

    if (!member) {
      throw new AppError('Member not found', 404);
    }

    await member.destroy();

    res.json({
      success: true,
      data: { message: 'Member removed successfully' },
    });
  } catch (error) {
    next(error);
  }
};

export const createInvitation = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { expiresIn = '7d', maxUses = null } = req.body;

    const durationMap: Record<string, number> = {
      '1d': 24,
      '7d': 7 * 24,
      '30d': 30 * 24,
    };

    const hours = durationMap[expiresIn] || 7 * 24;
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    const token = uuidv4().replace(/-/g, '');

    const invitation = await TeamInvitation.create({
      team_id: teamId,
      token,
      expires_at: maxUses === 0 ? null : expiresAt,
      max_uses: maxUses === 0 ? null : maxUses,
      created_by: req.user.id,
    });

    res.status(201).json({
      success: true,
      data: {
        invitation: {
          ...invitation.toJSON(),
          share_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/invite/${token}`,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const joinTeamWithInvitation = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { token } = req.params;

    const invitation = await TeamInvitation.findOne({
      where: { token },
      include: [{ model: Team, as: 'Team' }],
    });

    if (!invitation) {
      throw new AppError('Invalid invitation', 400);
    }

    if (invitation.expires_at && invitation.expires_at < new Date()) {
      throw new AppError('Invitation has expired', 400);
    }

    if (invitation.max_uses && invitation.used_count >= invitation.max_uses) {
      throw new AppError('Invitation has reached maximum uses', 400);
    }

    const existingMember = await TeamMember.findOne({
      where: { team_id: invitation.team_id, user_id: req.user.id },
    });

    if (existingMember) {
      throw new AppError('Already a member of this team', 400);
    }

    await TeamMember.create({
      team_id: invitation.team_id,
      user_id: req.user.id,
      role: 'viewer',
    });

    await invitation.update({ used_count: invitation.used_count + 1 });

    res.json({
      success: true,
      data: {
        team: (invitation as any).Team,
        role: 'viewer',
      },
    });
  } catch (error) {
    next(error);
  }
};
