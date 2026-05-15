import React, { useState } from 'react';
import { Card, Input, Button, Form, message, Space, Typography } from 'antd';
import { MailOutlined, LockOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { portalAuthAPI } from '../../services/portalApi';
import { usePortalAuthStore } from '../../store/usePortalAuthStore';

const { Title, Text } = Typography;

const PortalLogin: React.FC = () => {
  const navigate = useNavigate();
  const login = usePortalAuthStore((state) => state.login);
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [codeSent, setCodeSent] = useState(false);
  const [countdown, setCountdown] = useState(0);

  const handleSendCode = async () => {
    const email = form.getFieldValue('email');
    if (!email) {
      message.warning('请先输入邮箱地址');
      return;
    }

    setLoading(true);
    try {
      await portalAuthAPI.sendVerificationCode(email);
      message.success('验证码已发送到您的邮箱');
      setCodeSent(true);
      setCountdown(60);
      
      const timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    } catch (error) {
      message.error('发送验证码失败');
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (values: { email: string; code: string }) => {
    setLoading(true);
    try {
      const response = await portalAuthAPI.loginWithCode(values.email, values.code);
      const { token, user } = response.data.data;
      login(token, user);
      message.success('登录成功');
      navigate('/portal');
    } catch (error) {
      message.error('登录失败，请检查验证码');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ 
      minHeight: '100vh', 
      display: 'flex', 
      alignItems: 'center', 
      justifyContent: 'center',
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)'
    }}>
      <Card style={{ width: 400, boxShadow: '0 4px 12px rgba(0,0,0,0.1)' }}>
        <div style={{ textAlign: 'center', marginBottom: 32 }}>
          <Title level={3} style={{ margin: 0 }}>客户自助服务门户</Title>
          <Text type="secondary">输入邮箱获取验证码登录</Text>
        </div>

        <Form form={form} layout="vertical" onFinish={handleLogin}>
          <Form.Item
            name="email"
            label="邮箱地址"
            rules={[
              { required: true, message: '请输入邮箱地址' },
              { type: 'email', message: '请输入有效的邮箱地址' },
            ]}
          >
            <Input
              prefix={<MailOutlined />}
              placeholder="请输入邮箱地址"
              size="large"
            />
          </Form.Item>

          <Form.Item
            name="code"
            label="验证码"
            rules={[{ required: true, message: '请输入验证码' }]}
          >
            <Space.Compact style={{ width: '100%' }}>
              <Input
                prefix={<LockOutlined />}
                placeholder="请输入验证码"
                size="large"
                maxLength={6}
              />
              <Button
                size="large"
                onClick={handleSendCode}
                disabled={countdown > 0}
                loading={loading}
              >
                {countdown > 0 ? `${countdown}s后重试` : '获取验证码'}
              </Button>
            </Space.Compact>
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Button
              type="primary"
              htmlType="submit"
              size="large"
              block
              loading={loading}
              disabled={!codeSent}
            >
              登录
            </Button>
          </Form.Item>
        </Form>
      </Card>
    </div>
  );
};

export default PortalLogin;
