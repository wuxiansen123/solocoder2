import React, { useEffect, useState } from 'react';
import { Card, Table, Tag, Button, Input, Select, Space, Empty, Typography } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { portalTicketAPI } from '../../services/portalApi';
import { Ticket } from '../../types';

const { Title } = Typography;
const { Option } = Select;

const PortalTicketList: React.FC = () => {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 10, total: 0 });
  const [filters, setFilters] = useState<any>({});

  const fetchTickets = async (page = 1, pageSize = 10) => {
    setLoading(true);
    try {
      const params: any = { page, pageSize, ...filters };
      const response = await portalTicketAPI.getTickets(params);
      const { tickets: data, total } = response.data.data;
      setTickets(data);
      setPagination({ current: page, pageSize, total });
    } catch (error) {
      console.error('获取工单列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTickets();
  }, [filters]);

  const handleTableChange = (pag: any) => {
    fetchTickets(pag.current, pag.pageSize);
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

  const statusLabels: Record<string, string> = {
    new: '新建',
    unassigned: '待分配',
    in_progress: '处理中',
    waiting_on_customer: '待您回复',
    resolved: '已解决',
    closed: '已关闭',
  };

  const columns = [
    {
      title: '工单号',
      dataIndex: 'ticketNumber',
      key: 'ticketNumber',
      width: 140,
      render: (text: string, record: Ticket) => (
        <a onClick={() => navigate(`/portal/tickets/${record.id}`)}>{text}</a>
      ),
    },
    {
      title: '标题',
      dataIndex: 'title',
      key: 'title',
      ellipsis: true,
    },
    {
      title: '优先级',
      dataIndex: 'priority',
      key: 'priority',
      width: 100,
      render: (priority: string) => (
        <Tag color={getPriorityColor(priority)}>{priority.toUpperCase()}</Tag>
      ),
    },
    {
      title: '状态',
      dataIndex: 'status',
      key: 'status',
      width: 120,
      render: (status: string) => <Tag>{statusLabels[status] || status}</Tag>,
    },
    {
      title: '处理人',
      dataIndex: ['assignee', 'fullName'],
      key: 'assignee',
      width: 120,
      render: (name: string) => name || '-',
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (date: string) => dayjs(date).format('YYYY-MM-DD HH:mm'),
    },
    {
      title: '操作',
      key: 'action',
      width: 100,
      render: (_: any, record: Ticket) => (
        <Button type="link" onClick={() => navigate(`/portal/tickets/${record.id}`)}>
          查看详情
        </Button>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 24 }}>
        <Title level={3} style={{ margin: 0 }}>我的工单</Title>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => navigate('/portal/create-ticket')}>
          提交工单
        </Button>
      </div>

      <Card>
        <Space style={{ marginBottom: 16 }} wrap>
          <Input.Search
            placeholder="搜索工单标题"
            allowClear
            enterButton={<SearchOutlined />}
            onSearch={(value) => setFilters((prev: any) => ({ ...prev, search: value || undefined }))}
            style={{ width: 300 }}
          />
          <Select
            placeholder="选择状态"
            allowClear
            style={{ width: 150 }}
            onChange={(value) => setFilters((prev: any) => ({ ...prev, status: value || undefined }))}
          >
            {Object.entries(statusLabels).map(([key, label]) => (
              <Option key={key} value={key}>{label}</Option>
            ))}
          </Select>
        </Space>

        <Table
          columns={columns}
          dataSource={tickets}
          rowKey="id"
          loading={loading}
          pagination={{
            ...pagination,
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total) => `共 ${total} 条`,
          }}
          onChange={handleTableChange}
          locale={{
            emptyText: <Empty description="暂无工单" />,
          }}
        />
      </Card>
    </div>
  );
};

export default PortalTicketList;
