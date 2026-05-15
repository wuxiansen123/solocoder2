import React, { useEffect, useState } from 'react';
import { Card, Button, message, Spin, Typography, Tag, Space, Divider } from 'antd';
import { ArrowLeftOutlined, LikeOutlined, DislikeOutlined } from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { portalKnowledgeAPI } from '../../services/portalApi';
import { KnowledgeArticle } from '../../types';

const { Title, Text, Paragraph } = Typography;

const PortalKnowledgeDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [article, setArticle] = useState<KnowledgeArticle | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchArticle = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const response = await portalKnowledgeAPI.getArticle(id);
      setArticle(response.data.data);
    } catch (error) {
      message.error('获取文章详情失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchArticle();
  }, [id]);

  const handleFeedback = async (isHelpful: boolean) => {
    if (!id) return;
    try {
      await portalKnowledgeAPI.submitFeedback(id, isHelpful);
      message.success(isHelpful ? '感谢您的反馈！' : '感谢您的反馈，我们会继续改进！');
    } catch (error) {
      message.error('反馈提交失败');
    }
  };

  if (loading) {
    return <Spin size="large" style={{ display: 'flex', justifyContent: 'center', padding: 100 }} />;
  }

  if (!article) {
    return <div>文章不存在</div>;
  }

  return (
    <div>
      <div style={{ marginBottom: 24 }}>
        <Button icon={<ArrowLeftOutlined />} onClick={() => navigate('/portal/knowledge')}>
          返回知识库
        </Button>
      </div>

      <Card>
        <Title level={3} style={{ marginBottom: 16 }}>{article.title}</Title>
        
        <Space style={{ marginBottom: 24 }}>
          <Tag color="blue">{article.category?.name || '未分类'}</Tag>
          <Text type="secondary">
            浏览 {article.viewCount} 次
          </Text>
          <Text type="secondary">
            更新于 {dayjs(article.updatedAt).format('YYYY-MM-DD HH:mm')}
          </Text>
        </Space>

        <Divider />

        <div style={{ fontSize: 16, lineHeight: 1.8 }}>
          <Paragraph>{article.content}</Paragraph>
        </div>

        <Divider />

        <div style={{ textAlign: 'center', padding: '24px 0' }}>
          <Text strong style={{ marginRight: 16 }}>这篇文章对您有帮助吗？</Text>
          <Space>
            <Button
              icon={<LikeOutlined />}
              onClick={() => handleFeedback(true)}
            >
              有帮助 ({article.helpfulCount || 0})
            </Button>
            <Button
              icon={<DislikeOutlined />}
              onClick={() => handleFeedback(false)}
            >
              没帮助 ({article.notHelpfulCount || 0})
            </Button>
          </Space>
        </div>
      </Card>
    </div>
  );
};

export default PortalKnowledgeDetail;
