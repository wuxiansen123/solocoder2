import React, { useEffect, useState } from 'react';
import { Card, Input, List, Empty, Typography, Tag, Spin, message, Divider } from 'antd';
import { SearchOutlined, BookOutlined, FileTextOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import dayjs from 'dayjs';
import { portalKnowledgeAPI } from '../../services/portalApi';
import { KnowledgeArticle, KnowledgeCategory } from '../../types';

const { Title, Text, Paragraph } = Typography;

const PortalKnowledge: React.FC = () => {
  const navigate = useNavigate();
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  const fetchCategories = async () => {
    try {
      const response = await portalKnowledgeAPI.getCategories();
      setCategories(response.data.data || []);
    } catch (error) {
      console.error('获取分类失败:', error);
    }
  };

  const searchArticles = async (query: string) => {
    if (!query.trim()) {
      setArticles([]);
      return;
    }

    setLoading(true);
    try {
      const response = await portalKnowledgeAPI.searchArticles(query);
      setArticles(response.data.data || []);
    } catch (error) {
      message.error('搜索失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
  }, []);

  const handleSearch = (value: string) => {
    setSearchQuery(value);
    searchArticles(value);
  };

  const getCategoryName = (categoryId: string) => {
    const category = categories.find((c) => c.id === categoryId);
    return category?.name || '-';
  };

  return (
    <div>
      <Title level={3} style={{ marginBottom: 24 }}>知识库</Title>

      <Card style={{ marginBottom: 24 }}>
        <Input.Search
          size="large"
          placeholder="搜索问题解决方案..."
          allowClear
          enterButton={<SearchOutlined />}
          onSearch={handleSearch}
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          prefix={<BookOutlined />}
        />
      </Card>

      {searchQuery && (
        <Card title={`搜索结果: "${searchQuery}"`} style={{ marginBottom: 24 }}>
          <Spin spinning={loading}>
            <List
              dataSource={articles}
              locale={{ emptyText: <Empty description="未找到相关文章" /> }}
              renderItem={(article) => (
                <List.Item
                  actions={[
                    <a key="view" onClick={() => navigate(`/portal/knowledge/${article.id}`)}>
                      查看详情
                    </a>,
                  ]}
                >
                  <List.Item.Meta
                    avatar={<FileTextOutlined style={{ fontSize: 24, color: '#1890ff' }} />}
                    title={
                      <Space>
                        <a onClick={() => navigate(`/portal/knowledge/${article.id}`)}>
                          {article.title}
                        </a>
                        <Tag color="blue">{getCategoryName(article.categoryId || '')}</Tag>
                      </Space>
                    }
                    description={
                      <div>
                        <Paragraph ellipsis={{ rows: 2 }} style={{ margin: 0 }}>
                          {article.content}
                        </Paragraph>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          浏览 {article.viewCount} 次 · {dayjs(article.updatedAt).format('YYYY-MM-DD')}
                        </Text>
                      </div>
                    }
                  />
                </List.Item>
              )}
            />
          </Spin>
        </Card>
      )}

      {!searchQuery && (
        <Card title="文章分类">
          <List
            grid={{ gutter: 16, column: 2, xs: 1, sm: 2, md: 2, lg: 3, xl: 3 }}
            dataSource={categories}
            renderItem={(category) => (
              <List.Item>
                <Card
                  hoverable
                  onClick={() => {
                    setSearchQuery(category.name);
                    searchArticles(category.name);
                  }}
                  style={{ cursor: 'pointer', textAlign: 'center' }}
                >
                  <BookOutlined style={{ fontSize: 32, color: '#1890ff', marginBottom: 8 }} />
                  <div>
                    <Text strong>{category.name}</Text>
                  </div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    点击搜索相关文章
                  </Text>
                </Card>
              </List.Item>
            )}
          />
        </Card>
      )}
    </div>
  );
};

export default PortalKnowledge;
