import React, { useEffect, useState } from 'react';
import { Row, Col, Card, Statistic, Spin } from 'antd';
import {
  FileTextOutlined,
  ClockCircleOutlined,
  CheckCircleOutlined,
  SmileOutlined,
  ThunderboltOutlined,
  SafetyOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import { reportAPI } from '../services/api';
import { DashboardStats, TrendData } from '../types';

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [statsRes, trendRes] = await Promise.all([
          reportAPI.getDashboardStats(),
          reportAPI.getTicketTrend(7),
        ]);
        setStats(statsRes.data.data);
        setTrendData(trendRes.data.data);
      } catch (error) {
        console.error('Failed to fetch dashboard data:', error);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const getTrendChartOption = () => ({
    tooltip: {
      trigger: 'axis',
    },
    legend: {
      data: ['新工单', '已解决'],
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: trendData.map((d) => d.date),
    },
    yAxis: {
      type: 'value',
    },
    series: [
      {
        name: '新工单',
        type: 'line',
        data: trendData.map((d) => d.created),
        smooth: true,
        areaStyle: {
          color: 'rgba(24, 144, 255, 0.2)',
        },
        lineStyle: {
          color: '#1890ff',
        },
      },
      {
        name: '已解决',
        type: 'line',
        data: trendData.map((d) => d.resolved),
        smooth: true,
        areaStyle: {
          color: 'rgba(82, 196, 26, 0.2)',
        },
        lineStyle: {
          color: '#52c41a',
        },
      },
    ],
  });

  if (loading) {
    return <Spin size="large" style={{ display: 'flex', justifyContent: 'center', padding: 100 }} />;
  }

  return (
    <div>
      <h2 style={{ marginBottom: 24 }}>仪表盘</h2>
      
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="今日工单"
              value={stats?.todayTickets || 0}
              prefix={<FileTextOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="待处理工单"
              value={stats?.pendingTickets || 0}
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#faad14' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="平均响应时间"
              value={stats?.avgFirstResponseTime || 0}
              suffix="分钟"
              prefix={<ThunderboltOutlined />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="平均解决时间"
              value={stats?.avgResolutionTime || 0}
              suffix="分钟"
              prefix={<CheckCircleOutlined />}
              valueStyle={{ color: '#13c2c2' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="SLA达标率"
              value={stats?.slaComplianceRate || 0}
              suffix="%"
              prefix={<SafetyOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8} lg={4}>
          <Card>
            <Statistic
              title="平均满意度"
              value={stats?.avgSatisfactionScore || 0}
              prefix={<SmileOutlined />}
              valueStyle={{ color: '#eb2f96' }}
              precision={1}
            />
          </Card>
        </Col>
      </Row>

      <Card title="工单趋势（近7天）" style={{ marginBottom: 24 }}>
        <ReactECharts option={getTrendChartOption()} style={{ height: 400 }} />
      </Card>
    </div>
  );
};

export default Dashboard;
