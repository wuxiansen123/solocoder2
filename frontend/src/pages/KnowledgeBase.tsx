import React, { useEffect, useState } from 'react';
import {
  Input,
  Card,
  List,
  Tag,
  Select,
  Space,
  Button,
  Modal,
  Form,
  message,
  Divider,
  Rate,
} from 'antd';
import { SearchOutlined, BookOutlined, EyeOutlined, LikeOutlined, DislikeOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { knowledgeAPI } from '../services/api';
import { KnowledgeArticle, KnowledgeCategory } from '../types';

const { Option } = Select;

const KnowledgeBase: React.FC = () => {
  const [articles, setArticles] = useState<KnowledgeArticle[]>([]);
  const [categories, setCategories] = useState<KnowledgeCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedArticle, setSelectedArticle] = useState<KnowledgeArticle | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | undefined>();
  const [form] = Form.useForm();

  const fetchCategories = async () => {
    try {
      const response = await knowledgeAPI.getCategories();
      setCategories(response.data.data);
    } catch (error) {
      message.error('获取分类失败');
    }
  };

  const fetchArticles = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (searchQuery) params.q = searchQuery;
      if (selectedCategory) params.categoryId = selectedCategory;
      
      const response = await knowledgeAPI.searchArticles(params);
      setArticles(response.data.data.articles || []);
    } catch (error) {
      message.error('搜索文章失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCategories();
    fetchArticles();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchArticles();
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery, selectedCategory]);

  const handleViewArticle = async (article: KnowledgeArticle) => {
    try {
      const response = await knowledgeAPI.getArticle(article.id);
      setSelectedArticle(response.data.data);
      setIsModalVisible(true);
    } catch (error) {
      message.error('获取文章详情失败');
    }
  };

  const handleFeedback = async (isHelpful: boolean) => {
    if (!selectedArticle) return;
    try {
      await knowledgeAPI.submitFeedback(selectedArticle.id, isHelpful);
      message.success(isHelpful ? '感谢您的反馈！' : '感谢您的反馈，我们会继续改进！');
      setSelectedArticle((prev) =>
        prev
          ? {
              ...prev,
              helpfulCount: isHelpful ? prev.helpfulCount + 1 : prev.helpfulCount,
              notHelpfulCount: !isHelpful ? prev.notHelpfulCount + 1 : prev.notHelpfulCount,
            }
          : null
      );
    } catch (error) {
      message.error('提交反馈失败');
    }
  };

  const renderCategories = (cats: KnowledgeCategory[], level = 0) => {
    return cats.map((cat) => (
      <Option key={cat.id} value={cat.id} style={{ paddingLeft: level * 20 }}>
        {cat.name}
      </Option>
    ));
  };

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>知识库</h2>

      <Card style={{ marginBottom: 24 }}>
        <Space wrap style={{ width: '100%' }}>
          <Input.Search
            placeholder="搜索知识库文章..."
            allowClear
            enterButton={<SearchOutlined />}
            size="large"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onSearch={(value) => setSearchQuery(value)}
            style={{ width: 400 }}
          />
          <Select
            placeholder="选择分类"
            allowClear
            size="large"
            style={{ width: 200 }}
            value={selectedCategory}
            onChange={setSelectedCategory}
          >
            <Option value="">全部分类</Option>
            {renderCategories(categories)}
          </Select>
        </Space>
      </Card>

      <List
        grid={{ gutter: 16, xs: 1, sm: 2, md: 2, lg: 3, xl: 3 }}
        dataSource={articles}
        loading={loading}
        pagination={{
          pageSize: 12,
          showSizeChanger: true,
          showQuickJumper: true,
        }}
        renderItem={(article) => (
          <List.Item>
            <Card
              hoverable
              onClick={() => handleViewArticle(article)}
              actions={[
                <span key="view">
                  <EyeOutlined /> {article.viewCount}
                </span>,
                <span key="helpful">
                  <LikeOutlined /> {article.helpfulCount}
                </span>,
              ]}
            >
              <Card.Meta
                avatar={<BookOutlined style={{ fontSize: 24, color: '#1890ff' }} />}
                title={article.title}
                description={
                  <Space direction="vertical" size="small" style={{ width: '100%' }}>
                    <div>
                      {article.tags?.slice(0, 3).map((tag) => (
                        <Tag key={tag} color="blue" style={{ marginBottom: 4 }}>
                          {tag}
                        </Tag>
                      ))}
                    </div>
                    <div style={{ color: '#999', fontSize: 12 }}>
                      创建于 {dayjs(article.createdAt).format('YYYY-MM-DD')}
                    </div>
                  </Space>
                }
              />
            </Card>
          </List.Item>
        )}
      />

      <Modal
        title={selectedArticle?.title}
        open={isModalVisible}
        onCancel={() => setIsModalVisible(false)}
        footer={null}
        width={800}
      >
        {selectedArticle && (
          <div>
            <div style={{ marginBottom: 16 }}>
              <Space>
                <Tag color="blue">{selectedArticle.category?.name}</Tag>
                <span>作者: {selectedArticle.author?.fullName}</span>
                <span>创建于: {dayjs(selectedArticle.createdAt).format('YYYY-MM-DD')}</span>
              </Space>
            </div>
            <Divider />
            <div
              style={{ marginBottom: 24, minHeight: 200 }}
              dangerouslySetInnerHTML={{ __html: selectedArticle.content }}
            />
            <Divider />
            <div style={{ textAlign: 'center' }}>
              <p>这篇文章对您有帮助吗？</p>
              <Space size="large">
                <Button
                  icon={<LikeOutlined />}
                  onClick={() => handleFeedback(true)}
                  type="primary"
                  ghost
                >
                  有帮助 ({selectedArticle.helpfulCount})
                </Button>
                <Button
                  icon={<DislikeOutlined />}
                  onClick={() => handleFeedback(false)}
                  danger
                  ghost
                >
                  没帮助 ({selectedArticle.notHelpfulCount})
                </Button>
              </Space>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default KnowledgeBase;
