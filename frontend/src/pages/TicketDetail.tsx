import React, { useEffect, useState } from 'react';
import {
  Card,
  Descriptions,
  Tag,
  Button,
  Select,
  Input,
  List,
  Avatar,
  Space,
  Divider,
  Row,
  Col,
  message,
  Spin,
} from 'antd';
import {
  UserOutlined,
  ArrowLeftOutlined,
  SendOutlined,
  ClockCircleOutlined,
  TagOutlined,
} from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { ticketAPI, recommendationAPI } from '../services/api';
import { Ticket, ReplyRecommendation } from '../types';
import RecommendationPanel from '../components/RecommendationPanel';
import Customer360Panel from '../components/Customer360Panel';

const { Option } = Select;
const { TextArea } = Input;

const TicketDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [replyContent, setReplyContent] = useState('');
  const [internalNote, setInternalNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [recommendations, setRecommendations] = useState<ReplyRecommendation[]>([]);
  const [recommendationsLoading, setRecommendationsLoading] = useState(false);

  const fetchTicket = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await ticketAPI.getTicket(id);
      setTicket(response.data.data);
    } catch (error) {
      message.error('获取工单详情失败');
    } finally {
      setLoading(false);
    }
  };

  const fetchRecommendations = async () => {
    if (!id) return;
    setRecommendationsLoading(true);
    try {
      const response = await recommendationAPI.getRecommendations(id);
      setRecommendations(response.data.data || []);
    } catch (error) {
      console.error('获取推荐失败');
    } finally {
      setRecommendationsLoading(false);
    }
  };

  useEffect(() => {
    fetchTicket();
  }, [id]);

  useEffect(() => {
    if (ticket && ticket.status !== 'closed' && ticket.status !== 'resolved') {
      fetchRecommendations();
    }
  }, [ticket?.id, ticket?.status]);

  const handleAcceptRecommendation = (recommendation: ReplyRecommendation) => {
    setReplyContent(recommendation.contentSummary);
  };

  const getPriorityColor = (priority: string) => {
    const colors: Record<string, string> = {
      low: 'green',
      medium: 'blue',
      high: 'orange',
      urgent: 'red',
    };
    return colors[priority] || 'default';
  };

  const getSlaColor = (status: string) => {
    const colors: Record<string, string> = {
      within: 'green',
      warning: 'orange',
      breached: 'red',
    };
    return colors[status] || 'default';
  };

  const statusLabels: Record<string, string> = {
    new: '新建',
    unassigned: '待分配',
    in_progress: '处理中',
    waiting_on_customer: '待客户回复',
    resolved: '已解决',
    closed: '已关闭',
  };

  const handleStatusChange = async (status: string) => {
    if (!id) return;
    try {
      await ticketAPI.updateStatus(id, status);
      message.success('状态更新成功');
      fetchTicket();
    } catch (error) {
      message.error('状态更新失败');
    }
  };

  const handleSendReply = async () => {
    if (!id || !replyContent.trim()) return;
    setSubmitting(true);
    try {
      await ticketAPI.addReply(id, replyContent, false);
      message.success('回复发送成功');
      setReplyContent('');
      fetchTicket();
    } catch (error) {
      message.error('发送失败');
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddNote = async () => {
    if (!id || !internalNote.trim()) return;
    setSubmitting(true);
    try {
      await ticketAPI.addReply(id, internalNote, true);
      message.success('备注添加成功');
      setInternalNote('');
      fetchTicket();
    } catch (error) {
      message.error('添加失败');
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
      <div style={{ marginBottom: 16 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/tickets')}>
          返回工单列表
        </Button>
      </div>

      <Row gutter={[16, 16]}>
        <Col xs={24} lg={16}>
          <Card title={`工单详情 - ${ticket.ticketNumber}`} style={{ marginBottom: 16 }}>
            <Descriptions column={2} bordered size="small">
              <Descriptions.Item label="标题" span={2}>{ticket.title}</Descriptions.Item>
              <Descriptions.Item label="优先级">
                <Tag color={getPriorityColor(ticket.priority)}>{ticket.priority.toUpperCase()}</Tag>
              </Descriptions.Item>
              <Descriptions.Item label="状态">
                <Select
                  value={ticket.status}
                  style={{ width: 150 }}
                  onChange={handleStatusChange}
                >
                  {Object.entries(statusLabels).map(([key, label]) => (
                    <Option key={key} value={key}>{label}</Option>
                  ))}
                </Select>
              </Descriptions.Item>
              <Descriptions.Item label="SLA状态">
                <Tag color={getSlaColor(ticket.slaStatus)}>
                  {ticket.slaStatus === 'within' ? '正常' : ticket.slaStatus === 'warning' ? '警告' : '超时'}
                </Tag>
              </Descriptions.Item>
              <Descriptions.Item label="处理人">{ticket.assignee?.fullName || '-'}</Descriptions.Item>
              <Descriptions.Item label="客户姓名">{ticket.customerName || '-'}</Descriptions.Item>
              <Descriptions.Item label="客户邮箱">{ticket.customerEmail || '-'}</Descriptions.Item>
              <Descriptions.Item label="客户电话">{ticket.customerPhone || '-'}</Descriptions.Item>
              <Descriptions.Item label="来源渠道">{ticket.sourceChannel}</Descriptions.Item>
              <Descriptions.Item label="创建时间">{dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm')}</Descriptions.Item>
            </Descriptions>

            {ticket.description && (
              <>
                <Divider />
                <div>
                  <h4>描述</h4>
                  <p style={{ whiteSpace: 'pre-wrap' }}>{ticket.description}</p>
                </div>
              </>
            )}
          </Card>

          <Card title="活动记录" style={{ marginBottom: 16 }}>
            <List
              dataSource={ticket.activities || []}
              renderItem={(activity) => (
                <List.Item>
                  <List.Item.Meta
                    avatar={<Avatar icon={<UserOutlined />} />}
                    title={
                      <Space>
                        <span>{activity.actor?.fullName || '系统'}</span>
                        <Tag color="blue">{activity.activityType}</Tag>
                      </Space>
                    }
                    description={dayjs(activity.createdAt).format('YYYY-MM-DD HH:mm')}
                  />
                  <div style={{ width: '100%', marginTop: 8 }}>
                    {activity.description && <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{activity.description}</p>}
                    {activity.oldValue && activity.newValue && (
                      <p style={{ margin: 0, color: '#666' }}>
                        从 "{activity.oldValue}" 改为 "{activity.newValue}"
                      </p>
                    )}
                  </div>
                </List.Item>
              )}
            />
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          {ticket && <Customer360Panel ticket={ticket} />}

          <RecommendationPanel
            recommendations={recommendations}
            loading={recommendationsLoading}
            onAccept={handleAcceptRecommendation}
          />

          <Card title="发送回复" style={{ marginBottom: 16, marginTop: 16 }}>
            <ReactQuill
              theme="snow"
              value={replyContent}
              onChange={setReplyContent}
              style={{ height: 200, marginBottom: 50 }}
              placeholder="输入回复内容..."
            />
            <Button
              type="primary"
              icon={<SendOutlined />}
              onClick={handleSendReply}
              loading={submitting}
              block
            >
              发送回复
            </Button>
          </Card>

          <Card title="添加内部备注" style={{ marginBottom: 16 }}>
            <TextArea
              rows={4}
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              placeholder="输入内部备注（客户不可见）..."
              style={{ marginBottom: 12 }}
            />
            <Button
              icon={<TagOutlined />}
              onClick={handleAddNote}
              loading={submitting}
              block
            >
              添加备注
            </Button>
          </Card>

          <Card title="时间记录">
            <Space direction="vertical" style={{ width: '100%' }}>
              <div>
                <ClockCircleOutlined style={{ marginRight: 8 }} />
                <span>首次响应时间: {ticket.firstResponseTime ? dayjs(ticket.firstResponseTime).format('YYYY-MM-DD HH:mm') : '-'}</span>
              </div>
              <div>
                <ClockCircleOutlined style={{ marginRight: 8 }} />
                <span>解决时间: {ticket.resolutionTime ? dayjs(ticket.resolutionTime).format('YYYY-MM-DD HH:mm') : '-'}</span>
              </div>
              {ticket.satisfactionScore && (
                <div>
                  <span>满意度评分: {ticket.satisfactionScore} / 5</span>
                </div>
              )}
            </Space>
          </Card>
        </Col>
      </Row>
    </div>
  );
};

export default TicketDetail;
