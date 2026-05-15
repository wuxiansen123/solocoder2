import React, { useEffect, useState } from 'react';
import { Card, Descriptions, Tag, Button, Input, List, Avatar, Space, Divider, message, Spin, Timeline, Typography } from 'antd';
import { ArrowLeftOutlined, SendOutlined, UserOutlined, ClockCircleOutlined } from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { portalTicketAPI } from '../../services/portalApi';
import { Ticket, TicketActivity } from '../../types';

const { Title, Text } = Typography;
const { TextArea } = Input;

const PortalTicketDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [replyContent, setReplyContent] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchTicket = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await portalTicketAPI.getTicket(id);
      setTicket(response.data.data);
    } catch (error) {
      message.error('获取工单详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTicket();
  }, [id]);

  const getPriorityColor = (priority: string) => {
    const colors: Record<string, string> = {
      low: 'green',
      medium: 'blue',
      high: 'orange',
      urgent: 'red',
    };
    return colors[priority] || 'default';
  };

  const statusLabels: Record<string, string> = {
    new: '新建',
    unassigned: '待分配',
    in_progress: '处理中',
    waiting_on_customer: '待您回复',
    resolved: '已解决',
    closed: '已关闭',
  };

  const handleSendReply = async () => {
    if (!id || !replyContent.trim()) return;
    setSubmitting(true);
    try {
      await portalTicketAPI.addReply(id, replyContent);
      message.success('回复发送成功');
      setReplyContent('');
      fetchTicket();
    } catch (error) {
      message.error('发送失败');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <Spin size="large" style={{ display: 'flex', justifyContent: 'center', padding: 100 }} />;
  }

  if (!ticket) {
    return <div>工单不存在</div>;
  }

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/portal/tickets')}>
          返回工单列表
        </Button>
      </div>

      <Card style={{ marginBottom: 24 }}>
        <Title level={4} style={{ marginBottom: 16 }}>工单详情</Title>
        <Descriptions column={2} bordered size="small">
          <Descriptions.Item label="工单号" span={2}>
            <Text strong>{ticket.ticketNumber}</Text>
          </Descriptions.Item>
          <Descriptions.Item label="标题" span={2}>{ticket.title}</Descriptions.Item>
          <Descriptions.Item label="优先级">
            <Tag color={getPriorityColor(ticket.priority)}>{ticket.priority.toUpperCase()}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="状态">
            <Tag color={ticket.status === 'resolved' || ticket.status === 'closed' ? 'green' : 'blue'}>
              {statusLabels[ticket.status]}
            </Tag>
          </Descriptions.Item>
          <Descriptions.Item label="处理人">{ticket.assignee?.fullName || '-'}</Descriptions.Item>
          <Descriptions.Item label="创建时间">
            {dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm')}
          </Descriptions.Item>
        </Descriptions>

        {ticket.description && (
          <>
            <Divider />
            <div>
              <Title level={5}>问题描述</Title>
              <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{ticket.description}</p>
            </div>
          </>
        )}
      </Card>

      <Card title="处理进度" style={{ marginBottom: 24 }}>
        <Timeline>
          {(ticket.activities || []).map((activity: TicketActivity) => (
            <Timeline.Item key={activity.id}>
              <Space direction="vertical" style={{ width: '100%' }}>
                <div>
                  <Text strong>{activity.actor?.fullName || '系统'}</Text>
                  <Text type="secondary" style={{ marginLeft: 8 }}>
                    <ClockCircleOutlined style={{ marginRight: 4 }} />
                    {dayjs(activity.createdAt).format('YYYY-MM-DD HH:mm')}
                  </Text>
                </div>
                {activity.description && (
                  <div style={{ marginTop: 8 }}>
                    <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{activity.description}</p>
                  </div>
                )}
              </Space>
            </Timeline.Item>
          ))}
        </Timeline>
      </Card>

      {(ticket.status !== 'closed' && ticket.status !== 'resolved') && (
        <Card title="发送回复">
          <TextArea
            rows={4}
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            placeholder="输入您的回复..."
            style={{ marginBottom: 16 }}
          />
          <Button
            type="primary"
            icon={<SendOutlined />}
            onClick={handleSendReply}
            loading={submitting}
            disabled={!replyContent.trim()}
          >
            发送回复
          </Button>
        </Card>
      )}
    </div>
  );
};

export default PortalTicketDetail;
