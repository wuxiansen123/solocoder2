import { Op } from 'sequelize';
import redisClient from '../config/redis';
import Ticket from '../models/Ticket';
import User from '../models/User';
import AssignmentNotification from '../models/AssignmentNotification';
import TicketActivity from '../models/TicketActivity';

// 分配配置常量
const ASSIGNMENT_COOLDOWN_SECONDS = 30; // 30秒冷却期，不重复分配
const MAX_ASSIGNMENTS_IN_WINDOW = 3; // 5分钟内最多分配3次
const ASSIGNMENT_WINDOW_MINUTES = 5; // 时间窗口
const LOCK_EXPIRE_SECONDS = 10; // Redis锁过期时间

export interface AssignmentResult {
  success: boolean;
  assigneeId?: string;
  reason?: string;
  needsManualAssignment?: boolean;
}

export class TicketAssignmentService {
  // 获取Redis锁
  private async acquireLock(ticketId: string): Promise<boolean> {
    const lockKey = `assign:lock:${ticketId}`;
    const result = await redisClient.set(lockKey, 'locked', {
      EX: LOCK_EXPIRE_SECONDS,
      NX: true,
    });
    return result === 'OK';
  }

  // 释放Redis锁
  private async releaseLock(ticketId: string): Promise<void> {
    const lockKey = `assign:lock:${ticketId}`;
    await redisClient.del(lockKey);
  }

  // 检查是否可以分配工单
  private async canAssignTicket(ticket: Ticket): Promise<{ canAssign: boolean; reason?: string }> {
    const now = new Date();

    // 检查是否已经标记为分配失败
    if (ticket.assignFailed) {
      return { canAssign: false, reason: '工单已标记为分配失败，需要人工介入' };
    }

    // 检查30秒冷却期
    if (ticket.lastAssignedAt) {
      const timeSinceLastAssign = (now.getTime() - ticket.lastAssignedAt.getTime()) / 1000;
      if (timeSinceLastAssign < ASSIGNMENT_COOLDOWN_SECONDS) {
        return {
          canAssign: false,
          reason: `距离上次分配不足${ASSIGNMENT_COOLDOWN_SECONDS}秒，处于冷却期`,
        };
      }
    }

    // 检查5分钟内的分配次数限制
    // 这里我们使用assignCount字段，实际应用中可能需要更精确的时间窗口统计
    // 简化方案：每次分配后assignCount+1，工单关闭或解决后重置
    if (ticket.assignCount >= MAX_ASSIGNMENTS_IN_WINDOW) {
      return {
        canAssign: false,
        reason: `5分钟内已分配${ticket.assignCount}次，超过最大限制${MAX_ASSIGNMENTS_IN_WINDOW}次`,
      };
    }

    return { canAssign: true };
  }

  // 获取可用的在线客服（简化版，实际应检查在线状态）
  private async getAvailableAgents(): Promise<User[]> {
    // 这里简化处理，实际应检查用户在线状态表
    const agents = await User.findAll({
      where: {
        role: 'agent',
        isActive: true,
      },
      order: [['lastLoginAt', 'DESC']],
      limit: 10,
    });
    return agents;
  }

  // 轮询策略选择客服
  private selectAgentRoundRobin(agents: User[], ticket: Ticket): User | null {
    if (agents.length === 0) return null;

    // 使用工单ID的哈希值进行轮询，确保同一工单不会反复分配给同一人
    const ticketHash = ticket.id.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    const index = (ticketHash + ticket.assignCount) % agents.length;
    return agents[index];
  }

  // 创建分配活动记录
  private async createAssignmentActivity(
    ticketId: string,
    assigneeId: string,
    assignedById?: string
  ): Promise<void> {
    await TicketActivity.create({
      ticketId,
      activityType: 'ticket_assigned',
      actorId: assignedById,
      description: `工单已分配给客服`,
      newValue: assigneeId,
    });
  }

  // 通知主管分配失败
  private async notifySupervisor(ticket: Ticket, reason: string): Promise<void> {
    // 查找主管用户
    const supervisors = await User.findAll({
      where: {
        role: 'supervisor',
        isActive: true,
      },
      limit: 5,
    });

    for (const supervisor of supervisors) {
      await AssignmentNotification.create({
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        reason,
        assigneeId: supervisor.id,
      });
    }

    // 标记工单为分配失败
    await ticket.update({ assignFailed: true });
  }

  // 执行工单分配
  async assignTicket(
    ticketId: string,
    assignedById?: string,
    targetAgentId?: string
  ): Promise<AssignmentResult> {
    const ticket = await Ticket.findByPk(ticketId);
    if (!ticket) {
      return { success: false, reason: '工单不存在' };
    }

    // 获取分布式锁
    const lockAcquired = await this.acquireLock(ticketId);
    if (!lockAcquired) {
      return { success: false, reason: '工单正在被其他进程分配，请稍后再试' };
    }

    try {
      // 重新获取工单状态（确保数据最新）
      await ticket.reload();

      // 检查是否可以分配
      const { canAssign, reason: cannotAssignReason } = await this.canAssignTicket(ticket);
      if (!canAssign) {
        // 如果超过最大分配次数，通知主管
        if (ticket.assignCount >= MAX_ASSIGNMENTS_IN_WINDOW) {
          await this.notifySupervisor(ticket, cannotAssignReason || '');
          return {
            success: false,
            reason: cannotAssignReason,
            needsManualAssignment: true,
          };
        }
        return { success: false, reason: cannotAssignReason };
      }

      let selectedAgent: User | null = null;

      if (targetAgentId) {
        // 指定客服分配
        selectedAgent = await User.findByPk(targetAgentId);
        if (!selectedAgent || !selectedAgent.isActive) {
          return { success: false, reason: '指定的客服不存在或不可用' };
        }
      } else {
        // 自动分配
        const availableAgents = await this.getAvailableAgents();
        if (availableAgents.length === 0) {
          await this.notifySupervisor(ticket, '没有可用的在线客服');
          return {
            success: false,
            reason: '没有可用的在线客服',
            needsManualAssignment: true,
          };
        }
        selectedAgent = this.selectAgentRoundRobin(availableAgents, ticket);
      }

      if (!selectedAgent) {
        return { success: false, reason: '无法选择合适的客服' };
      }

      // 执行分配
      await ticket.update({
        assigneeId: selectedAgent.id,
        status: 'in_progress',
        lastAssignedAt: new Date(),
        assignCount: ticket.assignCount + 1,
      });

      // 创建活动记录
      await this.createAssignmentActivity(ticketId, selectedAgent.id, assignedById);

      return {
        success: true,
        assigneeId: selectedAgent.id,
      };
    } finally {
      // 释放锁
      await this.releaseLock(ticketId);
    }
  }

  // 当客服离线时，将其名下的待处理工单重新置为待分配
  async reassignTicketsOnAgentOffline(agentId: string): Promise<void> {
    const tickets = await Ticket.findAll({
      where: {
        assigneeId: agentId,
        status: {
          [Op.in]: ['in_progress', 'waiting_on_customer'],
        },
      },
    });

    for (const ticket of tickets) {
      // 标记工单为待分配，但不清空assigneeId（便于追踪）
      await ticket.update({
        status: 'unassigned',
      });

      // 记录活动
      await TicketActivity.create({
        ticketId: ticket.id,
        activityType: 'agent_offline',
        description: '客服已离线，工单重新进入待分配队列',
      });

      // 注意：不自动触发重新分配，由规则引擎或定时任务统一处理
      // 这样可以避免客服批量离线时的分配风暴
    }
  }

  // 重置工单分配计数（工单解决或关闭时调用）
  async resetAssignmentCount(ticketId: string): Promise<void> {
    await Ticket.update(
      { assignCount: 0, assignFailed: false },
      { where: { id: ticketId } }
    );
  }

  // 获取分配失败的工单列表
  async getFailedAssignments(limit = 50): Promise<Ticket[]> {
    return Ticket.findAll({
      where: { assignFailed: true },
      order: [['updatedAt', 'DESC']],
      limit,
      include: [{ model: User, as: 'assignee' }],
    });
  }
}

export const ticketAssignmentService = new TicketAssignmentService();
