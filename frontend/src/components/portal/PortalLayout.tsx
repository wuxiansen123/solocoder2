import React from 'react';
import { Layout, Menu, Button, Avatar, Dropdown, Space } from 'antd';
import {
  FileTextOutlined,
  BookOutlined,
  PlusCircleOutlined,
  LogoutOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { Outlet, useNavigate, useLocation } from 'react-router-dom';
import { usePortalAuthStore } from '../../store/usePortalAuthStore';
import { portalAuthAPI } from '../../services/portalApi';

const { Header, Content, Sider } = Layout;

const PortalLayout: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = usePortalAuthStore();

  const handleLogout = async () => {
    try {
      await portalAuthAPI.logout();
    } catch (error) {
      console.error('Logout error:', error);
    }
    logout();
    navigate('/portal/login');
  };

  const menuItems = [
    {
      key: '/portal/tickets',
      icon: <FileTextOutlined />,
      label: '我的工单',
    },
    {
      key: '/portal/knowledge',
      icon: <BookOutlined />,
      label: '知识库',
    },
    {
      key: '/portal/create-ticket',
      icon: <PlusCircleOutlined />,
      label: '提交工单',
    },
  ];

  const userMenuItems = [
    {
      key: 'logout',
      icon: <LogoutOutlined />,
      label: '退出登录',
      onClick: handleLogout,
    },
  ];

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header style={{ 
        background: '#fff', 
        padding: '0 24px', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)',
      }}>
        <div style={{ fontSize: 20, fontWeight: 'bold', color: '#1890ff' }}>
          客户自助服务门户
        </div>
        <Dropdown menu={{ items: userMenuItems }} placement="bottomRight">
          <Space style={{ cursor: 'pointer' }}>
            <Avatar icon={<UserOutlined />} />
            <span>{user?.name || user?.email}</span>
          </Space>
        </Dropdown>
      </Header>

      <Layout>
        <Sider width={200} theme="light" style={{ borderRight: '1px solid #f0f0f0' }}>
          <Menu
            mode="inline"
            selectedKeys={[location.pathname]}
            items={menuItems}
            onClick={({ key }) => navigate(key)}
            style={{ height: '100%', borderRight: 0 }}
          />
        </Sider>

        <Content style={{ 
          padding: '24px', 
          background: '#f5f5f5',
          overflow: 'auto',
        }}>
          <Outlet />
        </Content>
      </Layout>
    </Layout>
  );
};

export default PortalLayout;
