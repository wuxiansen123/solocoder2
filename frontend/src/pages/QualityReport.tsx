import React, { useState, useEffect } from 'react';
import { Table, Card, DatePicker, Select, Progress, Statistic, Row, Col, Spin, message } from 'antd';
import { TrophyOutlined, CheckCircleOutlined, ClockCircleOutlined, SmileOutlined } from '@ant-design/icons';
import axios from '../services/api';

const { RangePicker } = DatePicker;
const { Option } = Select;

interface AgentPerformance {
  agentId: string;
  agentName: string;
  agentEmail: string;
  ticketCount: number;
  avgQualityScore: number;
  responseSpeedRate: number;
  resolutionEfficiencyRate: number;
  satisfactionRate: number;
}

const QualityReport: React.FC = () => {
  const [data, setData] = useState<AgentPerformance[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState<[string, string] | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (dateRange) {
        params.startDate = dateRange[0];
        params.endDate = dateRange[1];
      }
      const response = await axios.get('/quality/report', { params });
      setData(response.data.data);
    } catch (error) {
      message.error('获取报表数据失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [dateRange]);

  const columns = [
    {
      title: '客服人员',
      dataIndex: 'agentName',
      key: 'agentName',
      fixed: 'left' as const,
    },
    {
      title: '处理工单数量',
      dataIndex: 'ticketCount',
      key: 'ticketCount',
      sorter: (a: AgentPerformance, b: AgentPerformance) => a.ticketCount - b.ticketCount,
    },
    {
      title: '平均质量评分',
      dataIndex: 'avgQualityScore',
      key: 'avgQualityScore',
      render: (score: number) => (
        <div>
          <Progress
            type="circle"
            percent={score * 25}
            size="small"
            format={() => `${score}/4`}
          />
        </div>
      ),
      sorter: (a: AgentPerformance, b: AgentPerformance) => a.avgQualityScore - b.avgQualityScore,
    },
    {
      title: '响应速度达标率',
      dataIndex: 'responseSpeedRate',
      key: 'responseSpeedRate',
      render: (rate: number) => (
        <Progress percent={rate} status={rate >= 80 ? 'success' : 'active'} />
      ),
      sorter: (a: AgentPerformance, b: AgentPerformance) => a.responseSpeedRate - b.responseSpeedRate,
    },
    {
      title: '解决效率达标率',
      dataIndex: 'resolutionEfficiencyRate',
      key: 'resolutionEfficiencyRate',
      render: (rate: number) => (
        <Progress percent={rate} status={rate >= 80 ? 'success' : 'active'} />
      ),
      sorter: (a: AgentPerformance, b: AgentPerformance) => a.resolutionEfficiencyRate - b.resolutionEfficiencyRate,
    },
    {
      title: '客户满意度',
      dataIndex: 'satisfactionRate',
      key: 'satisfactionRate',
      render: (rate: number) => (
        <Progress percent={rate} status={rate >= 80 ? 'success' : 'active'} />
      ),
      sorter: (a: AgentPerformance, b: AgentPerformance) => a.satisfactionRate - b.satisfactionRate,
    },
  ];

  const avgStats = data.length > 0
    ? {
        avgTicketCount: Math.round(data.reduce((sum, d) => sum + d.ticketCount, 0) / data.length),
        avgQualityScore: (data.reduce((sum, d) => sum + d.avgQualityScore, 0) / data.length).toFixed(2),
        avgResponseRate: Math.round(data.reduce((sum, d) => sum + d.responseSpeedRate, 0) / data.length),
        avgSatisfactionRate: Math.round(data.reduce((sum, d) => sum + d.satisfactionRate, 0) / data.length),
      }
    : null;

  return (
    <div>
      <div style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2>质量评估报表</h2>
        <RangePicker
          showTime
          onChange={(dates) => {
            if (dates && dates[0] && dates[1]) {
              setDateRange([dates[0].toISOString(), dates[1].toISOString()]);
            } else {
              setDateRange(null);
            }
          }}
        />
      </div>

      {avgStats && (
        <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="平均处理工单"
                value={avgStats.avgTicketCount}
                prefix={<TrophyOutlined />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="平均质量评分"
                value={avgStats.avgQualityScore}
                suffix="/4"
                prefix={<CheckCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="平均响应达标率"
                value={avgStats.avgResponseRate}
                suffix="%"
                prefix={<ClockCircleOutlined />}
              />
            </Card>
          </Col>
          <Col xs={24} sm={12} md={6}>
            <Card>
              <Statistic
                title="平均满意度"
                value={avgStats.avgSatisfactionRate}
                suffix="%"
                prefix={<SmileOutlined />}
              />
            </Card>
          </Col>
        </Row>
      )}

      <Card>
        <Table
          columns={columns}
          dataSource={data}
          rowKey="agentId"
          loading={loading}
          pagination={{ pageSize: 10 }}
          scroll={{ x: 1000 }}
        />
      </Card>
    </div>
  );
};

export default QualityReport;
