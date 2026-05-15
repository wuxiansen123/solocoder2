import { Op } from 'sequelize';
import { Ticket, CustomerTag, CustomerTagRule } from '../models';

export class CustomerTagService {
    private async evaluateRule(
        customerEmail: string,
        rule: CustomerTagRule
    ): Promise<boolean> {
        const condition = rule.conditionJson;

        switch (condition.type) {
            case 'ticket_count': {
                const { days, threshold } = condition;
                const cutoffDate = new Date();
                cutoffDate.setDate(cutoffDate.getDate() - days);

                const count = await Ticket.count({
                    where: {
                        customerEmail,
                        createdAt: { [Op.gte]: cutoffDate },
                    },
                });

                return count >= threshold;
            }

            case 'avg_satisfaction': {
                const { days, threshold } = condition;
                const cutoffDate = new Date();
                cutoffDate.setDate(cutoffDate.getDate() - days);

                const tickets = await Ticket.findAll({
                    where: {
                        customerEmail,
                        satisfactionScore: { [Op.not]: null },
                        createdAt: { [Op.gte]: cutoffDate },
                    },
                    attributes: ['satisfactionScore'],
                });

                if (tickets.length === 0) return false;

                const avg =
                    tickets.reduce((sum, t) => sum + (t.satisfactionScore || 0), 0) /
                    tickets.length;
                return avg < threshold;
            }

            case 'total_spend': {
                return false;
            }

            case 'first_ticket': {
                const count = await Ticket.count({
                    where: { customerEmail },
                });
                return count === 1;
            }

            default:
                return false;
        }
    }

    async calculateTagsForCustomer(customerEmail: string): Promise<void> {
        const rules = await CustomerTagRule.findAll({
            where: { isEnabled: true },
            order: [['priority', 'DESC']],
        });

        const existingTags = await CustomerTag.findAll({
            where: { customerEmail },
            include: [{ model: CustomerTagRule, as: 'rule' }],
        });

        const existingTagNames = existingTags.map((tag) => tag.tagName);

        for (const rule of rules) {
            const shouldApply = await this.evaluateRule(customerEmail, rule);
            const alreadyHasTag = existingTagNames.includes(rule.tagName);

            if (shouldApply && !alreadyHasTag) {
                await CustomerTag.create({
                    customerEmail,
                    tagName: rule.tagName,
                });
            } else if (!shouldApply && alreadyHasTag) {
                await CustomerTag.destroy({
                    where: { customerEmail, tagName: rule.tagName },
                });
            }
        }
    }

    async getCustomerTags(customerEmail: string): Promise<CustomerTag[]> {
        return CustomerTag.findAll({
            where: { customerEmail },
            include: [{ model: CustomerTagRule, as: 'rule' }],
        });
    }

    async getCustomerSummary(customerEmail: string) {
        const totalTickets = await Ticket.count({ where: { customerEmail } });

        const recentTickets = await Ticket.findAll({
            where: { customerEmail },
            order: [['createdAt', 'DESC']],
            limit: 5,
            attributes: [
                'id',
                'ticketNumber',
                'title',
                'status',
                'createdAt',
                'satisfactionScore',
            ],
        });

        const avgResponseTime = await this.calculateAverageResponseTime(customerEmail);
        const avgResolutionTime = await this.calculateAverageResolutionTime(customerEmail);
        const tags = await this.getCustomerTags(customerEmail);

        return {
            customerEmail,
            totalTickets,
            recentTickets,
            avgResponseTime,
            avgResolutionTime,
            tags,
        };
    }

    private async calculateAverageResponseTime(customerEmail: string): Promise<number> {
        const tickets = await Ticket.findAll({
            where: {
                customerEmail,
                firstResponseTime: { [Op.not]: null },
            },
            attributes: ['createdAt', 'firstResponseTime'],
        });

        if (tickets.length === 0) return 0;

        const totalMinutes = tickets.reduce((sum, ticket) => {
            const created = new Date(ticket.createdAt).getTime();
            const responded = new Date(ticket.firstResponseTime!).getTime();
            return sum + (responded - created) / (1000 * 60);
        }, 0);

        return Math.round(totalMinutes / tickets.length);
    }

    private async calculateAverageResolutionTime(customerEmail: string): Promise<number> {
        const tickets = await Ticket.findAll({
            where: {
                customerEmail,
                resolutionTime: { [Op.not]: null },
            },
            attributes: ['createdAt', 'resolutionTime'],
        });

        if (tickets.length === 0) return 0;

        const totalMinutes = tickets.reduce((sum, ticket) => {
            const created = new Date(ticket.createdAt).getTime();
            const resolved = new Date(ticket.resolutionTime!).getTime();
            return sum + (resolved - created) / (1000 * 60);
        }, 0);

        return Math.round(totalMinutes / tickets.length);
    }
}

export const customerTagService = new CustomerTagService();
