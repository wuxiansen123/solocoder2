import React, { useState } from 'react';
import {
  Button,
  Space,
  Modal,
  Form,
  Select,
  Input,
  message,
  Tag,
  Popconfirm,
} from 'antd';
import {
  CheckOutlined,
  UserOutlined,
  TagOutlined,
  FileTextOutlined,
  ExportOutlined,
} from '@ant-design/icons';
import axios from '../services/api';

const { Option } = Select;
const { TextArea } = Input;

interface BatchOperationToolbarProps {
  selectedRowKeys: string[];
  onSuccess?: () => void;
}

type OperationType = 'update_status' | 'assign' | 'update_priority' | 'add_tags' | 'add_note' | 'export';

const BatchOperationToolbar: React.FC<BatchOperationToolbarProps> = ({ selectedRowKeys, onSuccess }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const [currentOperation, setCurrentOperation] = useState<OperationType | null>(null);
  const [loading, setLoading] = useState(false);
  const [form] = Form.useForm();

  const operationConfig: Record<OperationType, { label: string; icon: React.ReactNode; fields: string[] }> = {
    update_status: {
      label: '批量更新状态',
      icon: <CheckOutlined />,
      fields: ['status'],
    },
    assign: {
      label: '批量分配',
      icon: <UserOutlined />,
      fields: ['assigneeId'],
    },
    update_priority: {
      label: '批量更新优先级',
      icon: <TagOutlined />,
      fields: ['priority'],
    },
    add_tags: {
      label: '批量添加标签',
      icon: <TagOutlined />,
      fields: ['tags'],
    },
    add_note: {
      label: '批量添加备注',
      icon: <FileTextOutlined />,
      fields: ['note'],
    },
    export: {
      label: '导出工单',
      icon: <ExportOutlined />,
      fields: [],
    },
  };

  const handleOperationClick = (operation: OperationType) => {
    if (selectedRowKeys.length === 0) {
      message.warning('请先选择工单');
      return;
    }
    setCurrentOperation(operation);
    form.resetFields();
    setModalVisible(true);
  };

  const handleConfirm = async () => {
    if (!currentOperation) return;

    try {
      const values = await form.validateFields();
      setLoading(true);

      if (currentOperation === 'export') {
        await handleExport();
      } else {
        await axios.post('/batch/execute', {
          ticketIds: selectedRowKeys,
          operation: currentOperation,
          params: values,
        });
        message.success(`成功处理 ${selectedRowKeys.length} 个工单`);
      }

      setModalVisible(false);
      onSuccess?.();
    } catch (error) {
      message.error('操作失败');
    } finally {
      setLoading(false);
    }
  };

  const handleExport = async () => {
    try {
      const response = await axios.post('/batch/export', { ticketIds: selectedRowKeys }, { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', `tickets_${Date.now()}.csv`);
      document.body.appendChild(link);
      link.click();
      link.remove();
      message.success('导出成功');
    } catch (error) {
      message.error('导出失败');
    }
  };

  const renderFormFields = () => {
    if (!currentOperation) return null;
    const config = operationConfig[currentOperation];

    return (
      <>
        {config.fields.includes('status') && (
          <Form.Item name="status" label="目标状态" rules={[{ required: true }]}>
            <Select>
              <Option value="in_progress">处理中</Option>
              <Option value="resolved">已解决</Option>
              <Option value="closed">已关闭</Option>
              <Option value="waiting_on_customer">待客户回复</Option>
            </Select>
          </Form.Item>
        )}
        {config.fields.includes('assigneeId') && (
          <Form.Item name="assigneeId" label="分配给" rules={[{ required: true }]}>
            <Select placeholder="请选择处理人">
            </Select>
          </Form.Item>
        )}
        {config.fields.includes('priority') && (
          <Form.Item name="priority" label="优先级" rules={[{ required: true }]}>
            <Select>
              <Option value="low">低</Option>
              <Option value="medium">中</Option>
              <Option value="high">高</Option>
              <Option value="urgent">紧急</Option>
            </Select>
          </Form.Item>
        )}
        {config.fields.includes('tags') && (
          <Form.Item name="tags" label="标签" rules={[{ required: true }]}>
            <Select mode="tags" placeholder="输入标签，按回车添加">
            </Select>
          </Form.Item>
        )}
        {config.fields.includes('note') && (
          <Form.Item name="note" label="备注内容" rules={[{ required: true }]}>
            <TextArea rows={4} placeholder="请输入备注内容" />
          </Form.Item>
        )}
      </>
    );
  };

  return (
    <div style={{ marginBottom: 16 }}>
      <Space wrap>
        <Tag color="blue">{selectedRowKeys.length} 个已选择</Tag>
        <Button icon={<CheckOutlined />} onClick={() => handleOperationClick('update_status')}>
          更新状态
        </Button>
        <Button icon={<UserOutlined />} onClick={() => handleOperationClick('assign')}>
          批量分配
        </Button>
        <Button icon={<TagOutlined />} onClick={() => handleOperationClick('update_priority')}>
          更新优先级
        </Button>
        <Button icon={<TagOutlined />} onClick={() => handleOperationClick('add_tags')}>
          添加标签
        </Button>
        <Button icon={<FileTextOutlined />} onClick={() => handleOperationClick('add_note')}>
          添加备注
        </Button>
        <Button icon={<ExportOutlined />} onClick={() => handleOperationClick('export')}>
          导出
        </Button>
      </Space>

      <Modal
        title={currentOperation ? operationConfig[currentOperation].label : ''}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        confirmLoading={loading}
      >
        <div style={{ marginBottom: 16 }}>
          选定 <Tag color="blue">{selectedRowKeys.length}</Tag> 个工单进行操作
        </div>
        <Form form={form} layout="vertical" onFinish={handleConfirm}>
          {renderFormFields()}
        </Form>
      </Modal>
    </div>
  );
};

export default BatchOperationToolbar;
