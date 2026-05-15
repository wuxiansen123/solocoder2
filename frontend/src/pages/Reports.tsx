import React, { useEffect, useState } from 'react';
import {
  Card,
  DatePicker,
  Space,
  Table,
  Tag,
  Progress,
  Row,
  Col,
  Statistic,
} from 'antd';
import {
  UserOutlined,
  ClockCircleOutlined,
  FileTextOutlined,
  SmileOutlined,
} from '@ant-design/icons';
import ReactECharts from 'echarts-for-react';
import dayjs from 'dayjs';
import { reportAPI } from '../services/api';
import { TrendData, AgentPerformance, DashboardStats } from '../types';

const { RangePicker } = DatePicker;

const Reports: React.FC = () => {
  const [trendData, setTrendData] = useState<TrendData[]>([]);
  const [agentPerformance, setAgentPerformance] = useState<AgentPerformance[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [dateRange, setDateRange] = useState<[dayjs.Dayjs, dayjs.Dayjs] | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (dateRange && dateRange[0] && dateRange[1]) {
        params.startDate = dateRange[0].startOf('day').toISOString();
        params.endDate = dateRange[1].endOf('day').toISOString();
      }

      const [trendRes, agentRes, statsRes] = await Promise.all([
        reportAPI.getTicketTrend(30),
        reportAPI.getAgentPerformance(params),
        reportAPI.getDashboardStats(),
      ]);

      setTrendData(trendRes.data.data);
      setAgentPerformance(agentRes.data.data);
      setStats(statsRes.data.data);
    } catch (error) {
      console.error('Failed to fetch report data:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [dateRange]);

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
        itemStyle: { color: '#1890ff' },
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
        itemStyle: { color: '#52c41a' },
      },
    ],
  });

  const getPerformanceChartOption = () => ({
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    legend: {
      data: ['处理工单数', '平均响应时间(分钟)', '平均解决时间(分钟)'],
    },
    grid: {
      left: '3%',
      right: '4%',
      bottom: '3%',
      containLabel: true,
    },
    xAxis: {
      type: 'category',
      data: agentPerformance.map((a) => a.agentName),
    },
    yAxis: [
      { type: 'value', name: '数量' },
      { type: 'value', name: '分钟' },
    ],
    series: [
      {
        name: '处理工单数',
        type: 'bar',
        data: agentPerformance.map((a) => a.ticketsHandled),
        itemStyle: { color: '#1890ff' },
      },
      {
        name: '平均响应时间(分钟)',
        type: 'bar',
        yAxisIndex: 1,
        data: agentPerformance.map((a) => a.avgFirstResponseTime),
        itemStyle: { color: '#52c41a' },
      },
      {
        name: '平均解决时间(分钟)',
        type: 'bar',
        yAxisIndex: 1,
        data: agentPerformance.map((a) => a.avgResolutionTime),
        itemStyle: { color: '#faad14' },
      },
    ],
  });

  const agentColumns = [
    {
      title: '客服人员',
      dataIndex: 'agentName',
      key: 'agentName',
      render: (name: string) => (
        <Space>
          <UserOutlined />
          {name}
        </Space>
      ),
    },
    {
      title: '处理工单数',
      dataIndex: 'ticketsHandled',
      key: 'ticketsHandled',
      render: (count: number) => (
        <Tag color="blue">
          <FileTextOutlined /> {count}
        </Tag>
      ),
    },
    {
      title: '平均响应时间',
      dataIndex: 'avgFirstResponseTime',
      key: 'avgFirstResponseTime',
      render: (time: number) => (
        <Space>
          <ClockCircleOutlined />
          {time} 分钟
        </Space>
      ),
    },
    {
      title: '平均解决时间',
      dataIndex: 'avgResolutionTime',
      key: 'avgResolutionTime',
      render: (time: number) => (
        <Space>
          <ClockCircleOutlined />
          {time} 分钟
        </Space>
      ),
    },
    {
      title: '满意度',
      dataIndex: 'avgSatisfactionScore',
      key: 'avgSatisfactionScore',
      render: (score: number) => (
        <Space>
          <SmileOutlined />
          <Progress
            type="circle"
            percent={Math.round((score / 5) * 100)}
            size="small"
            format={() => score.toFixed(1)}
          />
        </Space>
      ),
    },
  ];

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24 }}>
        <h2>报表分析</h2>
        <RangePicker
          showTime
          format="YYYY-MM-DD HH:mm"
          placeholder={['开始日期', '结束日期']}
          onChange={(dates) => setDateRange(dates as [dayjs.Dayjs, dayjs.Dayjs])}
        />
      </div>

      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        <Col xs={24} sm={12} md={8}>
          <Card>
            <Statistic
              title="平均响应时间"
              value={stats?.avgFirstResponseTime || 0}
              suffix="分钟"
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#1890ff' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card>
            <Statistic
              title="平均解决时间"
              value={stats?.avgResolutionTime || 0}
              suffix="分钟"
              prefix={<ClockCircleOutlined />}
              valueStyle={{ color: '#52c41a' }}
            />
          </Card>
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Card>
            <Statistic
              title="SLA达标率"
              value={stats?.slaComplianceRate || 0}
              suffix="%"
              prefix={<Progress percent={stats?.slaComplianceRate || 0} size="small" />}
              valueStyle={{ color: '#722ed1' }}
            />
          </Card>
        </Col>
      </Row>

      <Card title="工单趋势（近30天）" style={{ marginBottom: 24 }} loading={loading}>
        <ReactECharts option={getTrendChartOption()} style={{ height: 400 }} />
      </Card>

      <Card title="客服绩效对比" style={{ marginBottom: 24 }} loading={loading}>
        <ReactECharts option={getPerformanceChartOption()} style={{ height: 400 }} />
      </Card>

      <Card title="客服人员详情" loading={loading}>
        <Table
          columns={agentColumns}
          dataSource={agentPerformance}
          rowKey="agentId"
          pagination={false}
        />
      </Card>
    </div>
  );
};

export default Reports;
