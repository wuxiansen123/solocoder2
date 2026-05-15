import React, { useState, useEffect } from 'react';
import { Card, Button, Space, Progress, message, Spin } from 'antd';
import { BulbOutlined, LikeOutlined, DislikeOutlined } from '@ant-design/icons';
import axios from '../services/api';

interface Recommendation {
  id: string;
  sourceTicketId: string;
  targetTicketId: string;
  contentSummary: string;
  similarityScore: number;
  status: string;
}

interface RecommendationPanelProps {
  ticketId: string;
  onAccept?: (content: string) => void;
}

const RecommendationPanel: React.FC<RecommendationPanelProps> = ({ ticketId, onAccept }) => {
  const [recommendations, setRecommendations] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(false);

  const fetchRecommendations = async () => {
    if (!ticketId) return;
    setLoading(true);
    try {
      const response = await axios.get(`/recommendations/ticket/${ticketId}`);
      setRecommendations(response.data.data);
    } catch (error) {
      console.error('获取推荐失败:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRecommendations();
  }, [ticketId]);

  const handleAccept = async (rec: Recommendation) => {
    try {
      await axios.put(`/recommendations/${rec.id}/accept`);
      message.success('已采纳该推荐');
      if (onAccept) {
        onAccept(rec.contentSummary);
      }
      fetchRecommendations();
    } catch (error) {
      message.error('操作失败');
    }
  };

  const handleReject = async (rec: Recommendation) => {
    try {
      await axios.put(`/recommendations/${rec.id}/reject`);
      message.success('已拒绝该推荐');
      fetchRecommendations();
    } catch (error) {
      message.error('操作失败');
    }
  };

  if (loading) {
    return (
      <Card title="智能回复推荐">
        <div style={{ textAlign: 'center', padding: '20px' }}>
          <Spin />
        </div>
      </Card>
    );
  }

  if (recommendations.length === 0) {
    return (
      <Card title="智能回复推荐">
        <div style={{ textAlign: 'center', padding: '20px', color: '#999' }}>
          <BulbOutlined style={{ fontSize: 48, marginBottom: 16 }} />
          <p>暂无可用的智能推荐</p>
        </div>
      </Card>
    );
  }

  return (
    <Card title="智能回复推荐">
      <Space direction="vertical" style={{ width: '100%' }}>
        {recommendations.map((rec) => (
          <Card
            key={rec.id}
            size="small"
            type={rec.status === 'accepted' ? 'inner' : 'default'}
            style={{
              opacity: rec.status === 'rejected' ? 0.5 : 1,
            }}
          >
            <div style={{ marginBottom: 8 }}>
              <Progress
                percent={Math.round(rec.similarityScore * 100)}
                size="small"
                status="active"
                format={(percent) => `相似度: ${percent}%`}
              />
            </div>
            <p style={{ marginBottom: 12, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
              {rec.contentSummary}
            </p>
            {rec.status === 'suggested' && (
              <Space>
                <Button
                  type="primary"
                  size="small"
                  icon={<LikeOutlined />}
                  onClick={() => handleAccept(rec)}
                >
                  采纳
                </Button>
                <Button
                  size="small"
                  icon={<DislikeOutlined />}
                  onClick={() => handleReject(rec)}
                >
                  不采纳
                </Button>
              </Space>
            )}
            {rec.status === 'accepted' && <span style={{ color: '#52c41a' }}>已采纳</span>}
            {rec.status === 'rejected' && <span style={{ color: '#ff4d4f' }}>已拒绝</span>}
          </Card>
        ))}
      </Space>
    </Card>
  );
};

export default RecommendationPanel;
