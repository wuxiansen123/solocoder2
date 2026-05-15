import { Op } from 'sequelize';
import { Ticket, SlaPolicy, TicketActivity, Notification, User } from '../models';

export const checkAndUpdateSlaStatus = async (ticket: Ticket) => {
  const slaPolicy = await SlaPolicy.findOne({
    where: { priority: ticket.priority, isActive: true },
  });

  if (!slaPolicy) {
    return ticket;
  }

  const now = new Date();
  const createdAt = new Date(ticket.createdAt);
  const elapsedMinutes = (now.getTime() - createdAt.getTime()) / (1000 * 60);

  const warningThreshold = slaPolicy.firstResponseMinutes * (slaPolicy.warningThreshold / 100);
  const breachThreshold = slaPolicy.firstResponseMinutes;

  let newStatus = ticket.slaStatus;
  
  if (!ticket.firstResponseTime) {
    if (elapsedMinutes >= breachThreshold) {
      newStatus = 'breached';
    } else if (elapsedMinutes >= warningThreshold) {
      newStatus = 'warning';
    } else {
      newStatus = 'within';
    }
  }

  if (newStatus !== ticket.slaStatus) {
    ticket.slaStatus = newStatus;
    await ticket.save();

    if (ticket.assigneeId) {
      let notificationType = '';
      let title = '';

      if (newStatus === 'warning' && !ticket.slaWarningSent) {
        notificationType = 'sla_warning';
        title = `工单 ${ticket.ticketNumber} SLA即将超时`;
        ticket.slaWarningSent = true;
      } else if (newStatus === 'breached' && !ticket.slaBreachSent) {
        notificationType = 'sla_breach';
        title = `工单 ${ticket.ticketNumber} SLA已超时`;
        ticket.slaBreachSent = true;
      }

      if (notificationType) {
        await Notification.create({
          recipientId: ticket.assigneeId,
          notificationType: notificationType as any,
          title,
          content: `工单标题: ${ticket.title}`,
          ticketId: ticket.id,
        });
        await ticket.save();
      }
    }
  }

  return ticket;
};

export const runSlaCheck = async () => {
  const openTickets = await Ticket.findAll({
    where: {
      status: {
        [Op.notIn]: ['resolved', 'closed'],
      },
    },
  });

  for (const ticket of openTickets) {
    await checkAndUpdateSlaStatus(ticket);
  }

  console.log(`SLA check completed for ${openTickets.length} tickets`);
};
