import React, { useState, useEffect } from 'react';
import { Card, Tag, Statistic, List, Avatar, Spin, message } from 'antd';
import { UserOutlined, FileTextOutlined, ClockCircleOutlined, StarOutlined } from '@ant-design/icons';
import axios from '../services/api';

interface CustomerTag {
  tagName: string;
}

interface RecentTicket {
  id: string;
  ticketNumber: string;
  title: string;
  status: string;
  createdAt: string;
  satisfactionScore?: number;
}

interface CustomerSummary {
  customerEmail: string;
  totalTickets: number;
  avgResponseTime: number;
  avgResolutionTime: number;
  recentTickets: RecentTicket[];
  tags: CustomerTag[];
}

interface Customer360PanelProps {
  customerEmail?: string;
}

const Customer360Panel: React.FC<Customer360PanelProps> = ({ customerEmail }) => {
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchSummary = async () => {
    if (!customerEmail) return;
    setLoading(true);
    try {
      const response = await axios.get(`/customers/${customerEmail}/summary`);
      setSummary(response.data.data);
    } catch (error) {
      message.error('获取客户信息失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSummary();
  }, [customerEmail]);

  if (loading) {
    return (
      <Card title="客户360视图">
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <Spin />
        </div>
      </Card>
    );
  }

  if (!summary) {
    return (
      <Card title="客户360视图">
        <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
          <UserOutlined style={{ fontSize: 48, marginBottom: 16 }} />
          <p>选择工单以查看客户信息</p>
        </div>
      </Card>
    );
  }

  const getTagColor = (tagName: string) => {
    if (tagName.includes('VIP')) return '#722ed1';
    if (tagName.includes('高频')) return '#fa8c16';
    if (tagName.includes('不满意')) return '#f5222d';
    if (tagName.includes('新')) return '#52c41a';
    return '#1890ff';
  };

  const statusColors: Record<string, string> = {
    new: 'blue',
    unassigned: 'orange',
    in_progress: 'processing',
    waiting_on_customer: 'warning',
    resolved: 'success',
    closed: 'default',
  };

  return (
    <Card title="客户360视图">
      <div style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
          <Avatar size={48} icon={<UserOutlined />} />
          <div style={{ marginLeft: 12 }}>
            <div style={{ fontWeight: 500 }}>{summary.customerEmail}</div>
          </div>
        </div>
        <div>
          {summary.tags.map((tag) => (
            <Tag key={tag.tagName} color={getTagColor(tag.tagName)}>
              {tag.tagName}
            </Tag>
          ))}
          {summary.tags.length === 0 && <span style={{ color: '#999' }}>暂无标签</span>}
        </div>
      </div>

      <div style={{ marginBottom: 16 }}>
        <Statistic
          title="工单总数"
          value={summary.totalTickets}
          prefix={<FileTextOutlined />}
          valueStyle={{ fontSize: 20 }}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Statistic
          title="平均响应时间"
          value={summary.avgResponseTime}
          suffix="分钟"
          prefix={<ClockCircleOutlined />}
          valueStyle={{ fontSize: 20 }}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
        <Statistic
          title="平均解决时间"
          value={summary.avgResolutionTime}
          suffix="分钟"
          prefix={<ClockCircleOutlined />}
          valueStyle={{ fontSize: 20 }}
        />
      </div>

      <div>
        <h4 style={{ marginBottom: 12 }}>最近工单</h4>
        <List
          dataSource={summary.recentTickets}
          locale={{ emptyText: '暂无工单' }}
          renderItem={(ticket) => (
            <List.Item key={ticket.id}>
              <List.Item.Meta
                avatar={<Avatar icon={<FileTextOutlined />} />}
                title={
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>{ticket.ticketNumber}</span>
                    <Tag color={statusColors[ticket.status] || 'default'}>{ticket.status}</Tag>
                  </div>
                }
                description={
                  <div>
                    <div style={{ marginBottom: 4 }}>{ticket.title}</div>
                    {ticket.satisfactionScore && (
                      <div>
                        <StarOutlined style={{ color: '#faad14' }} />
                        <span style={{ marginLeft: 4 }}>{ticket.satisfactionScore}/5</span>
                      </div>
                    )}
                  </div>
                }
              />
            </List.Item>
          )}
        />
      </div>
    </Card>
  );
};

export default Customer360Panel;
