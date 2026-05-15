import React, { useEffect, useState } from 'react';
import {
  Table,
  Button,
  Input,
  Select,
  DatePicker,
  Space,
  Tag,
  Card,
  Modal,
  Form,
  message,
} from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { ticketAPI, batchAPI } from '../services/api';
import { Ticket } from '../types';
import BatchOperationToolbar from '../components/BatchOperationToolbar';

const { RangePicker } = DatePicker;
const { Option } = Select;

const TicketList: React.FC = () => {
  const navigate = useNavigate();
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(false);
  const [pagination, setPagination] = useState({ current: 1, pageSize: 20, total: 0 });
  const [filters, setFilters] = useState<any>({});
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [form] = Form.useForm();
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [selectedRows, setSelectedRows] = useState<Ticket[]>([]);

  const fetchTickets = async (page = 1, pageSize = 20) => {
    setLoading(true);
    try {
      const params: any = { page, pageSize, ...filters };
      if (filters.startDate && filters.endDate) {
        params.startDate = filters.startDate.toISOString();
        params.endDate = filters.endDate.toISOString();
      }
      const response = await ticketAPI.getTickets(params);
      const { tickets: data, total } = response.data.data;
      setTickets(data);
      setPagination({ current: page, pageSize, total });
    } catch (error) {
      message.error('获取工单列表失败');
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

  const handleSearch = (value: string) => {
    setFilters((prev: any) => ({ ...prev, search: value || undefined }));
  };

  const handleStatusChange = (value: string) => {
    setFilters((prev: any) => ({ ...prev, status: value || undefined }));
  };

  const handlePriorityChange = (value: string) => {
    setFilters((prev: any) => ({ ...prev, priority: value || undefined }));
  };

  const handleDateChange = (dates: any) => {
    if (dates && dates[0] && dates[1]) {
      setFilters((prev: any) => ({
        ...prev,
        startDate: dates[0].startOf('day').toDate(),
        endDate: dates[1].endOf('day').toDate(),
      }));
    } else {
      setFilters((prev: any) => {
        const { startDate, endDate, ...rest } = prev;
        return rest;
      });
    }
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

  const columns = [
    {
      title: '工单号',
      dataIndex: 'ticketNumber',
      key: 'ticketNumber',
      width: 140,
      render: (text: string) => <a onClick={() => navigate(`/tickets/${tickets.find(t => t.ticketNumber === text)?.id}`)}>{text}</a>,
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
      title: '客户',
      dataIndex: 'customerName',
      key: 'customerName',
      width: 120,
    },
    {
      title: '处理人',
      dataIndex: ['assignee', 'fullName'],
      key: 'assignee',
      width: 120,
      render: (name: string) => name || '-',
    },
    {
      title: 'SLA状态',
      dataIndex: 'slaStatus',
      key: 'slaStatus',
      width: 100,
      render: (status: string) => (
        <Tag color={getSlaColor(status)}>
          {status === 'within' ? '正常' : status === 'warning' ? '警告' : '超时'}
        </Tag>
      ),
    },
    {
      title: '创建时间',
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 180,
      render: (date: string) => dayjs(date).format('YYYY-MM-DD HH:mm'),
    },
  ];

  const handleCreateTicket = async (values: any) => {
    try {
      await ticketAPI.createTicket({
        ...values,
        sourceChannel: 'api',
        status: 'unassigned',
      });
      message.success('工单创建成功');
      setIsModalVisible(false);
      form.resetFields();
      fetchTickets();
    } catch (error) {
      message.error('创建工单失败');
    }
  };

  const handleSelectChange = (newSelectedRowKeys: React.Key[], selectedRows: Ticket[]) => {
    setSelectedRowKeys(newSelectedRowKeys);
    setSelectedRows(selectedRows);
  };

  const handleBatchOperation = async (operation: string, params?: any) => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择工单');
      return;
    }

    try {
      await batchAPI.executeBatch({
        ticketIds: selectedRowKeys,
        operation,
        params,
      });
      message.success('批量操作成功');
      setSelectedRowKeys([]);
      setSelectedRows([]);
      fetchTickets();
    } catch (error) {
      message.error('批量操作失败');
    }
  };

  const rowSelection = {
    selectedRowKeys,
    onChange: handleSelectChange,
  };

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
        <h2>工单管理</h2>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => setIsModalVisible(true)}>
          新建工单
        </Button>
      </div>

      <Card style={{ marginBottom: 16 }}>
        <Space wrap>
          <Input.Search
            placeholder="搜索工单标题"
            allowClear
            enterButton={<SearchOutlined />}
            onSearch={handleSearch}
            style={{ width: 300 }}
          />
          <Select
            placeholder="选择状态"
            allowClear
            style={{ width: 150 }}
            onChange={handleStatusChange}
          >
            {Object.entries(statusLabels).map(([key, label]) => (
              <Option key={key} value={key}>{label}</Option>
            ))}
          </Select>
          <Select
            placeholder="选择优先级"
            allowClear
            style={{ width: 150 }}
            onChange={handlePriorityChange}
          >
            <Option value="low">低</Option>
            <Option value="medium">中</Option>
            <Option value="high">高</Option>
            <Option value="urgent">紧急</Option>
          </Select>
          <RangePicker
            showTime
            format="YYYY-MM-DD HH:mm"
            placeholder={['开始日期', '结束日期']}
            onChange={handleDateChange}
          />
        </Space>
      </Card>

      <BatchOperationToolbar
        selectedCount={selectedRowKeys.length}
        onOperation={handleBatchOperation}
        onClearSelection={() => {
          setSelectedRowKeys([]);
          setSelectedRows([]);
        }}
      />

      <Table
        rowSelection={rowSelection}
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
        scroll={{ x: 1200 }}
      />

      <Modal
        title="新建工单"
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        onOk={() => form.submit()}
        width={600}
      >
        <Form form={form} layout="vertical" onFinish={handleCreateTicket}>
          <Form.Item name="title" label="标题" rules={[{ required: true, message: '请输入标题' }]}>
            <Input placeholder="请输入工单标题" />
          </Form.Item>
          <Form.Item name="description" label="描述">
            <Input.TextArea rows={4} placeholder="请输入工单描述" />
          </Form.Item>
          <Form.Item name="customerName" label="客户姓名">
            <Input placeholder="请输入客户姓名" />
          </Form.Item>
          <Form.Item name="customerEmail" label="客户邮箱" rules={[{ type: 'email', message: '请输入有效邮箱' }]}>
            <Input placeholder="请输入客户邮箱" />
          </Form.Item>
          <Form.Item name="customerPhone" label="客户电话">
            <Input placeholder="请输入客户电话" />
          </Form.Item>
          <Form.Item name="priority" label="优先级" initialValue="medium">
            <Select>
              <Option value="low">低</Option>
              <Option value="medium">中</Option>
              <Option value="high">高</Option>
              <Option value="urgent">紧急</Option>
            </Select>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default TicketList;
