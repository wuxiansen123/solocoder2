import React, { useState, useEffect } from 'react';
import {
  Table,
  Button,
  Switch,
  Space,
  Modal,
  Form,
  Input,
  Select,
  Card,
  Tag,
  message,
  Popconfirm,
} from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined } from '@ant-design/icons';
import axios from '../services/api';

const { Option } = Select;
const { TextArea } = Input;

interface Condition {
  field: string;
  operator: string;
  value: string;
}

interface Action {
  action: string;
  params: Record<string, any>;
}

interface AutomationRule {
  id: string;
  name: string;
  description?: string;
  triggerPoint: string;
  conditionGroups: Array<{ logic: string; conditions: Condition[] }>;
  actions: Action[];
  priority: number;
  isEnabled: boolean;
  createdAt: string;
}

const triggerPoints = [
  { value: 'on_ticket_created', label: '工单创建时' },
  { value: 'on_status_changed', label: '状态变更时' },
  { value: 'on_priority_changed', label: '优先级变更时' },
  { value: 'on_customer_reply', label: '客户回复时' },
  { value: 'on_sla_breach', label: 'SLA超时时' },
  { value: 'on_assigned', label: '工单分配时' },
];

const fieldOptions = [
  { value: 'status', label: '状态' },
  { value: 'priority', label: '优先级' },
  { value: 'categoryId', label: '分类ID' },
  { value: 'sourceChannel', label: '来源渠道' },
  { value: 'assigneeId', label: '处理人ID' },
  { value: 'slaStatus', label: 'SLA状态' },
];

const operatorOptions = [
  { value: 'equals', label: '等于' },
  { value: 'not_equals', label: '不等于' },
  { value: 'contains', label: '包含' },
  { value: 'greater_than', label: '大于' },
  { value: 'less_than', label: '小于' },
  { value: 'in', label: '在列表中' },
  { value: 'is_null', label: '为空' },
  { value: 'is_not_null', label: '不为空' },
];

const actionTypes = [
  { value: 'update_field', label: '更新字段' },
  { value: 'assign', label: '分配工单' },
  { value: 'auto_reply', label: '自动回复' },
  { value: 'webhook', label: '调用Webhook' },
  { value: 'send_email', label: '发送邮件' },
];

const AutomationRules: React.FC = () => {
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [modalVisible, setModalVisible] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null);
  const [form] = Form.useForm();

  const fetchRules = async () => {
    setLoading(true);
    try {
      const response = await axios.get('/automation');
      setRules(response.data.data);
    } catch (error) {
      message.error('获取规则列表失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRules();
  }, []);

  const handleToggleEnabled = async (id: string, isEnabled: boolean) => {
    try {
      await axios.put(`/automation/${id}`, { isEnabled });
      message.success(isEnabled ? '规则已启用' : '规则已禁用');
      fetchRules();
    } catch (error) {
      message.error('操作失败');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await axios.delete(`/automation/${id}`);
      message.success('规则已删除');
      fetchRules();
    } catch (error) {
      message.error('删除失败');
    }
  };

  const handleSubmit = async (values: any) => {
    try {
      if (editingRule) {
        await axios.put(`/automation/${editingRule.id}`, values);
        message.success('规则更新成功');
      } else {
        await axios.post('/automation', values);
        message.success('规则创建成功');
      }
      setModalVisible(false);
      form.resetFields();
      fetchRules();
    } catch (error) {
      message.error('操作失败');
    }
  };

  const columns = [
    { title: '规则名称', dataIndex: 'name', key: 'name' },
    {
      title: '触发点',
      dataIndex: 'triggerPoint',
      key: 'triggerPoint',
      render: (val: string) => {
        const tp = triggerPoints.find((t) => t.value === val);
        return tp ? tp.label : val;
      },
    },
    {
      title: '条件数量',
      key: 'conditionCount',
      render: (_: any, record: AutomationRule) => (
        <Tag color="blue">
          {record.conditionGroups.reduce((sum, g) => sum + g.conditions.length, 0)} 个条件
        </Tag>
      ),
    },
    {
      title: '动作数量',
      key: 'actionCount',
      render: (_: any, record: AutomationRule) => (
        <Tag color="green">{record.actions.length} 个动作</Tag>
      ),
    },
    { title: '优先级', dataIndex: 'priority', key: 'priority' },
    {
      title: '状态',
      dataIndex: 'isEnabled',
      key: 'isEnabled',
      render: (val: boolean, record: AutomationRule) => (
        <Switch
          checked={val}
          onChange={(checked) => handleToggleEnabled(record.id, checked)}
        />
      ),
    },
    {
      title: '操作',
      key: 'actions',
      render: (_: any, record: AutomationRule) => (
        <Space>
          <Button
            type="link"
            icon={<EditOutlined />}
            onClick={() => {
              setEditingRule(record);
              form.setFieldsValue(record);
              setModalVisible(true);
            }}
          >
            编辑
          </Button>
          <Popconfirm
            title="确定要删除这个规则吗？"
            onConfirm={() => handleDelete(record.id)}
            okText="确定"
            cancelText="取消"
          >
            <Button type="link" danger icon={<DeleteOutlined />}>
              删除
            </Button>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between' }}>
        <h2>自动化规则管理</h2>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            setEditingRule(null);
            form.resetFields();
            setModalVisible(true);
          }}
        >
          新建规则
        </Button>
      </div>

      <Table
        columns={columns}
        dataSource={rules}
        rowKey="id"
        loading={loading}
        pagination={{ pageSize: 10 }}
      />

      <Modal
        title={editingRule ? '编辑规则' : '新建规则'}
        open={modalVisible}
        onCancel={() => setModalVisible(false)}
        onOk={() => form.submit()}
        width={800}
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          initialValues={{
            triggerPoint: 'on_ticket_created',
            priority: 0,
            isEnabled: true,
            conditionGroups: [{ logic: 'AND', conditions: [] }],
            actions: [],
          }}
        >
          <Form.Item name="name" label="规则名称" rules={[{ required: true }]}>
            <Input placeholder="请输入规则名称" />
          </Form.Item>

          <Form.Item name="description" label="描述">
            <TextArea rows={3} placeholder="请输入规则描述" />
          </Form.Item>

          <Form.Item name="triggerPoint" label="触发点" rules={[{ required: true }]}>
            <Select>
              {triggerPoints.map((tp) => (
                <Option key={tp.value} value={tp.value}>
                  {tp.label}
                </Option>
              ))}
            </Select>
          </Form.Item>

          <Form.Item name="priority" label="优先级">
            <Input.Number min={0} max={100} />
          </Form.Item>

          <Form.Item label="条件组">
            <Form.List name="conditionGroups">
              {(groupFields, { add: addGroup, remove: removeGroup }) => (
                <div>
                  {groupFields.map((groupField, groupIndex) => (
                    <Card
                      key={groupField.key}
                      size="small"
                      title={`条件组 ${groupIndex + 1}`}
                      style={{ marginBottom: 16 }}
                      extra={
                        groupIndex > 0 && (
                          <Button type="link" danger onClick={() => removeGroup(groupIndex)}>
                            删除组
                          </Button>
                        )
                      }
                    >
                      <Form.Item {...groupField} name="logic" label="逻辑">
                        <Select style={{ width: 120 }}>
                          <Option value="AND">AND</Option>
                          <Option value="OR">OR</Option>
                        </Select>
                      </Form.Item>

                      <Form.List name={[groupField.name, 'conditions']}>
                        {(condFields, { add: addCond, remove: removeCond }) => (
                          <div>
                            {condFields.map((condField, condIndex) => (
                              <Space
                                key={condField.key}
                                style={{ display: 'flex', marginBottom: 8 }}
                                align="baseline"
                              >
                                <Form.Item
                                  {...condField}
                                  name={[condField.name, 'field']}
                                  rules={[{ required: true }]}
                                  noStyle
                                >
                                  <Select placeholder="字段" style={{ width: 150 }}>
                                    {fieldOptions.map((fo) => (
                                      <Option key={fo.value} value={fo.value}>
                                        {fo.label}
                                      </Option>
                                    ))}
                                  </Select>
                                </Form.Item>

                                <Form.Item
                                  {...condField}
                                  name={[condField.name, 'operator']}
                                  rules={[{ required: true }]}
                                  noStyle
                                >
                                  <Select placeholder="操作符" style={{ width: 120 }}>
                                    {operatorOptions.map((oo) => (
                                      <Option key={oo.value} value={oo.value}>
                                        {oo.label}
                                      </Option>
                                    ))}
                                  </Select>
                                </Form.Item>

                                <Form.Item
                                  {...condField}
                                  name={[condField.name, 'value']}
                                  noStyle
                                >
                                  <Input placeholder="值" style={{ width: 200 }} />
                                </Form.Item>

                                <Button
                                  type="link"
                                  danger
                                  onClick={() => removeCond(condIndex)}
                                >
                                  删除
                                </Button>
                              </Space>
                            ))}
                            <Button type="dashed" onClick={() => addCond()} block>
                              + 添加条件
                            </Button>
                          </div>
                        )}
                      </Form.List>
                    </Card>
                  ))}
                  <Button type="dashed" onClick={() => addGroup({ logic: 'AND', conditions: [] })} block>
                    + 添加条件组
                  </Button>
                </div>
              )}
            </Form.List>
          </Form.Item>

          <Form.Item label="动作">
            <Form.List name="actions">
              {(actionFields, { add: addAction, remove: removeAction }) => (
                <div>
                  {actionFields.map((actionField, actionIndex) => (
                    <Card
                      key={actionField.key}
                      size="small"
                      title={`动作 ${actionIndex + 1}`}
                      style={{ marginBottom: 16 }}
                      extra={
                        <Button type="link" danger onClick={() => removeAction(actionIndex)}>
                          删除
                        </Button>
                      }
                    >
                      <Form.Item
                        {...actionField}
                        name={[actionField.name, 'action']}
                        label="动作类型"
                        rules={[{ required: true }]}
                      >
                        <Select>
                          {actionTypes.map((at) => (
                            <Option key={at.value} value={at.value}>
                              {at.label}
                            </Option>
                          ))}
                        </Select>
                      </Form.Item>

                      <Form.Item {...actionField} name={[actionField.name, 'params']} label="参数">
                        <Input.TextArea rows={2} placeholder='JSON格式，例如: {"field": "status", "value": "resolved"}' />
                      </Form.Item>
                    </Card>
                  ))}
                  <Button type="dashed" onClick={() => addAction({ action: 'update_field', params: {} })} block>
                    + 添加动作
                  </Button>
                </div>
              )}
            </Form.List>
          </Form.Item>
        </Form>
      </Modal>
    </div>
  );
};

export default AutomationRules;
