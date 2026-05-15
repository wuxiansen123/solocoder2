import { Op } from 'sequelize';
import { AutomationRule, RuleExecutionLog, Ticket, User, TicketActivity, QuickReplyTemplate } from '../models';
import { ticketAssignmentService } from './ticketAssignmentService';

type TriggerPoint = 'on_ticket_created' | 'on_status_changed' | 'on_priority_changed' | 'on_customer_reply' | 'on_sla_breach' | 'on_assigned';

export class RuleEngine {
    private async evaluateCondition(ticket: Ticket, condition: { field: string; operator: string; value: any }): Promise<boolean> {
        const { field, operator, value } = condition;
        const ticketData = ticket.toJSON();
        const fieldValue = ticketData[field as keyof typeof ticketData];

        switch (operator) {
            case 'equals':
                return fieldValue === value;
            case 'not_equals':
                return fieldValue !== value;
            case 'contains':
                if (Array.isArray(fieldValue)) {
                    return fieldValue.includes(value);
                }
                return String(fieldValue).includes(String(value));
            case 'not_contains':
                if (Array.isArray(fieldValue)) {
                    return !fieldValue.includes(value);
                }
                return !String(fieldValue).includes(String(value));
            case 'greater_than':
                return Number(fieldValue) > Number(value);
            case 'less_than':
                return Number(fieldValue) < Number(value);
            case 'in':
                if (Array.isArray(value)) {
                    return value.includes(fieldValue);
                }
                return false;
            case 'not_in':
                if (Array.isArray(value)) {
                    return !value.includes(fieldValue);
                }
                return false;
            case 'is_null':
                return fieldValue === null || fieldValue === undefined;
            case 'is_not_null':
                return fieldValue !== null && fieldValue !== undefined;
            default:
                return false;
        }
    }

    private async evaluateConditionGroup(
        ticket: Ticket,
        group: { logic: 'AND' | 'OR'; conditions: Array<{ field: string; operator: string; value: any }> }
    ): Promise<boolean> {
        const results = await Promise.all(
            group.conditions.map((condition) => this.evaluateCondition(ticket, condition))
        );

        if (group.logic === 'AND') {
            return results.every((result) => result);
        } else {
            return results.some((result) => result);
        }
    }

    private async evaluateRule(ticket: Ticket, rule: AutomationRule): Promise<boolean> {
        for (const group of rule.conditionGroups) {
            const groupResult = await this.evaluateConditionGroup(ticket, group);
            if (!groupResult) {
                return false;
            }
        }
        return true;
    }

    private async executeAction(ticket: Ticket, action: { action: string; params: Record<string, any> }): Promise<{ success: boolean; message?: string }> {
        try {
            switch (action.action) {
                case 'update_field': {
                    const { field, value, mode } = action.params;
                    if (mode === 'append' && Array.isArray(ticket[field as keyof Ticket])) {
                        const currentValue = ticket[field as keyof Ticket] as any[];
                        const newValue = Array.isArray(value) ? [...currentValue, ...value] : [...currentValue, value];
                        (ticket as any)[field] = [...new Set(newValue)];
                    } else {
                        (ticket as any)[field] = value;
                    }
                    await ticket.save();
                    return { success: true, message: `字段 ${field} 已更新` };
                }

                case 'assign': {
                    const { userId, role } = action.params;
                    let assigneeId = userId;

                    if (role && !userId) {
                        const user = await User.findOne({ where: { role, isActive: true } });
                        if (user) {
                            assigneeId = user.id;
                        }
                    }

                    // 使用新的分配服务，包含锁保护和频次限制
                    const result = await ticketAssignmentService.assignTicket(ticket.id, undefined, assigneeId);
                    
                    if (result.success) {
                        return { success: true, message: `工单已分配给用户 ${result.assigneeId}` };
                    } else if (result.needsManualAssignment) {
                        return { success: false, message: `自动分配失败: ${result.reason}，已通知主管人工处理` };
                    } else {
                        return { success: false, message: `分配失败: ${result.reason}` };
                    }
                }

                case 'auto_reply': {
                    const { templateId, content } = action.params;
                    let replyContent = content;

                    if (templateId && !content) {
                        const template = await QuickReplyTemplate.findByPk(templateId);
                        if (template) {
                            replyContent = template.content;
                        }
                    }

                    if (replyContent) {
                        await TicketActivity.create({
                            ticketId: ticket.id,
                            activityType: 'reply_added',
                            description: replyContent.substring(0, 1000),
                        });
                        return { success: true, message: '自动回复已添加' };
                    }
                    return { success: false, message: '回复内容为空' };
                }

                case 'webhook': {
                    const { url, method = 'POST', headers = {} } = action.params;
                    try {
                        await fetch(url, {
                            method,
                            headers: { 'Content-Type': 'application/json', ...headers },
                            body: JSON.stringify(ticket.toJSON()),
                        });
                        return { success: true, message: 'Webhook已触发' };
                    } catch (webhookError) {
                        return { success: false, message: `Webhook调用失败: ${webhookError}` };
                    }
                }

                case 'send_email': {
                    return { success: true, message: '邮件通知功能待实现' };
                }

                default:
                    return { success: false, message: `未知的动作类型: ${action.action}` };
            }
        } catch (error) {
            return { success: false, message: `执行动作失败: ${(error as Error).message}` };
        }
    }

    async processTicket(ticket: Ticket, triggerPoint: TriggerPoint): Promise<RuleExecutionLog[]> {
        const rules = await AutomationRule.findAll({
            where: {
                triggerPoint,
                isEnabled: true,
            },
            order: [['priority', 'DESC']],
        });

        const logs: RuleExecutionLog[] = [];

        for (const rule of rules) {
            const conditionMatchResult = await this.evaluateRule(ticket, rule);
            const actionResults: Array<{ action: string; success: boolean; message?: string }> = [];

            if (conditionMatchResult) {
                for (const action of rule.actions) {
                    const result = await this.executeAction(ticket, action);
                    actionResults.push({ action: action.action, ...result });
                }
            }

            const log = await RuleExecutionLog.create({
                ruleId: rule.id,
                ticketId: ticket.id,
                triggerPoint,
                conditionMatchResult,
                actionResults,
            });

            logs.push(log);
        }

        return logs;
    }

    async processTicketCreated(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_ticket_created');
    }

    async processStatusChanged(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_status_changed');
    }

    async processPriorityChanged(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_priority_changed');
    }

    async processCustomerReply(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_customer_reply');
    }

    async processSlaBreach(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_sla_breach');
    }

    async processAssigned(ticket: Ticket): Promise<RuleExecutionLog[]> {
        return this.processTicket(ticket, 'on_assigned');
    }
}

export const ruleEngine = new RuleEngine();
