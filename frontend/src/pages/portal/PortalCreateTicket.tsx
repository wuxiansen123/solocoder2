import React, { useEffect, useState } from 'react';
import { Card, Form, Input, Select, Button, message, Steps, Typography, Space } from 'antd';
import { ArrowLeftOutlined, CheckOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { portalTicketAPI, portalKnowledgeAPI } from '../../services/portalApi';
import { KnowledgeCategory } from '../../types';

const { Title, Text } = Typography;
const { Option } = Select;
const { TextArea } = Input;

const PortalCreateTicket: React.FC = () => {
  const navigate = useNavigate();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [createdTicketId, setCreatedTicketId] = useState<string | null>(null);

  const fetchCategories = async () => {
    try {
      const response = await portalKnowledgeAPI.getCategories();
      setCategories(response.data.data || []);
    } catch (error) {
      console.error('获取分类失败:', error);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleSubmit = async (values: any) => {
    setLoading(true);
    try {
      const response = await portalTicketAPI.createTicket(values);
      setCreatedTicketId(response.data.data.id);
      setCurrentStep(2);
      message.success('工单提交成功！');
    } catch (error) {
      message.error('工单提交失败');
    } finally {
      setLoading(false);
    }
  };

  const handleNext = () => {
    form.validateFields(['categoryId']).then(() => {
      setCurrentStep(1);
    });
  };

  const steps = [
    {
      title: '选择分类',
      content: (
        <Form.Item
          name="categoryId"
          label="问题分类"
          rules={[{ required: true, message: '请选择问题分类' }]}
        >
          <Select
            placeholder="请选择问题所属分类"
            size="large"
            style={{ width: '100%' }}
          >
            {categories.map((category) => (
              <Option key={category.id} value={category.id}>
                {category.name}
              </Option>
            ))}
          </Select>
        </Form.Item>
      ),
    },
    {
      title: '描述问题',
      content: (
        <>
          <Form.Item
            name="title"
            label="标题"
            rules={[{ required: true, message: '请输入工单标题' }]}
          >
            <Input
              placeholder="请简要描述您遇到的问题"
              size="large"
            />
          </Form.Item>
          <Form.Item
            name="description"
            label="详细描述"
            rules={[{ required: true, message: '请输入问题详细描述' }]}
          >
            <TextArea
              rows={6}
              placeholder="请详细描述您遇到的问题，包括相关步骤、错误信息、截图等，以便我们更好地帮助您解决问题"
            />
          </Form.Item>
          <Form.Item
            name="priority"
            label="优先级"
            initialValue="medium"
          >
            <Select size="large" style={{ width: '100%' }}>
              <Option value="low">低 - 一般咨询或建议</Option>
              <Option value="medium">中 - 功能使用问题</Option>
              <Option value="high">高 - 业务受影响</Option>
              <Option value="urgent">紧急 - 核心业务瘫痪</Option>
            </Select>
          </Form.Item>
        </>
      ),
    },
    {
      title: '提交成功',
      content: (
        <div style={{ textAlign: 'center', padding: '40px 0' }}>
          <CheckOutlined style={{ fontSize: 64, color: '#52c41a', marginBottom: 24 }} />
          <Title level={3}>工单提交成功！</Title>
          <Text type="secondary" style={{ display: 'block', marginBottom: 24 }}>
            我们已收到您的工单，客服人员会尽快与您联系。
          </Text>
          <Space>
            <Button type="primary" onClick={() => navigate(`/portal/tickets/${createdTicketId}`)}>
              查看工单详情
            </Button>
            <Button onClick={() => navigate('/portal/tickets')}>
              返回工单列表
            </Button>
          </Space>
        </div>
      ),
    },
  ];

  return (
    <div>
      {currentStep < 2 && (
        <div style={{ marginBottom: 24 }}>
          <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/portal/tickets')}>
            返回工单列表
          </Button>
        </div>
      )}

      <Card>
        {currentStep < 2 && (
          <>
            <Title level={3} style={{ marginBottom: 24 }}>提交工单</Title>
            <Steps current={currentStep} style={{ marginBottom: 32 }}>
              {steps.map((step, index) => (
                <Steps.Step key={index} title={step.title} />
              ))}
            </Steps>
          </>
        )}

        <Form
          form={form}
          layout="vertical"
          onFinish={handleSubmit}
          style={{ maxWidth: 600, margin: '0 auto' }}
        >
          <div style={{ minHeight: 200 }}>
            {steps[currentStep].content}
          </div>

          {currentStep < 2 && (
            <Form.Item style={{ marginTop: 24, textAlign: currentStep === 0 ? 'right' : 'center' }}>
              <Space>
                {currentStep > 0 && (
                  <Button onClick={() => setCurrentStep(currentStep - 1)}>
                    上一步
                  </Button>
                )}
                {currentStep < 1 ? (
                  <Button type="primary" onClick={handleNext}>
                    下一步
                  </Button>
                ) : (
                  <Button type="primary" htmlType="submit" loading={loading}>
                    提交工单
                  </Button>
                )}
              </Space>
            </Form.Item>
          )}
        </Form>
      </Card>
    </div>
  );
};

export default PortalCreateTicket;
