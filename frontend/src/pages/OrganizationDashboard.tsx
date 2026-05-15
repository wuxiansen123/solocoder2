import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from 'recharts';
import { organizationAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';

const OrganizationDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [organizations, setOrganizations] = useState<any[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<any>(null);
  const [statistics, setStatistics] = useState<any>(null);
  const [members, setMembers] = useState<any[]>([]);
  const [templates, setTemplates] = useState<any[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [newOrg, setNewOrg] = useState({ name: '', size: '', industry: '' });
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('candidate');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadOrganizations();
  }, []);

  const loadOrganizations = async () => {
    try {
      const response = await organizationAPI.list();
      setOrganizations(response.data.data);
      if (response.data.data.length > 0) {
        selectOrganization(response.data.data[0].id);
      }
    } catch (error) {
      console.error('Failed to load organizations:', error);
    } finally {
      setLoading(false);
    }
  };

  const selectOrganization = async (orgId: number) => {
    try {
      const [statsRes, membersRes, templatesRes] = await Promise.all([
        organizationAPI.getStatistics(orgId),
        organizationAPI.getMembers(orgId),
        organizationAPI.getTemplates(orgId),
      ]);
      setStatistics(statsRes.data.data);
      setMembers(membersRes.data.data);
      setTemplates(templatesRes.data.data);
      setSelectedOrg(organizations.find((o) => o.id === orgId));
    } catch (error) {
      console.error('Failed to load organization data:', error);
    }
  };

  const handleCreateOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await organizationAPI.create(newOrg);
      setShowCreateModal(false);
      loadOrganizations();
      setNewOrg({ name: '', size: '', industry: '' });
    } catch (error) {
      console.error('Failed to create organization:', error);
    }
  };

  const handleInviteMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrg) return;
    try {
      await organizationAPI.inviteMember(selectedOrg.id, {
        email: inviteEmail,
        role: inviteRole,
      });
      setShowInviteModal(false);
      setInviteEmail('');
      alert('邀请已发送');
    } catch (error) {
      console.error('Failed to invite member:', error);
    }
  };

  const radarData = statistics
    ? [
        { dimension: '内容完整', score: statistics.avg_dimensions.completeness },
        { dimension: '逻辑清晰', score: statistics.avg_dimensions.clarity },
        { dimension: '专业深度', score: statistics.avg_dimensions.depth },
        { dimension: '表达流畅', score: statistics.avg_dimensions.fluency },
        { dimension: '自信心', score: statistics.avg_dimensions.confidence || 5 },
      ]
    : [];

  const scoreTrendData = statistics?.score_trend?.map((item: any) => ({
    date: item.date?.split('T')[0] || '',
    score: item.score,
  })) || [];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">企业管理中心</h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          + 创建组织
        </button>
      </div>

      {organizations.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="text-6xl mb-4">🏢</div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">暂无组织</h2>
          <p className="text-gray-500 mb-6">创建您的第一个企业组织，开始管理面试流程</p>
          <button
            onClick={() => setShowCreateModal(true)}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            创建组织
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-12 gap-6">
          <div className="col-span-3">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
              <h2 className="font-semibold text-gray-900 mb-4">我的组织</h2>
              <div className="space-y-2">
                {organizations.map((org) => (
                  <button
                    key={org.id}
                    onClick={() => selectOrganization(org.id)}
                    className={`w-full p-3 rounded-lg text-left transition-colors ${selectedOrg?.id === org.id ? 'bg-blue-50 border-blue-200 border' : 'bg-gray-50 hover:bg-gray-100'}`}
                  >
                    <div className="font-medium text-gray-900">{org.name}</div>
                    <div className="text-sm text-gray-500">{org.industry || '未设置行业'}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="col-span-9 space-y-6">
            {selectedOrg && statistics && (
              <>
                <div className="grid grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <div className="text-sm text-gray-500">总面试数</div>
                    <div className="text-2xl font-bold text-gray-900">{statistics.total_interviews}</div>
                  </div>
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <div className="text-sm text-gray-500">团队成员</div>
                    <div className="text-2xl font-bold text-gray-900">{statistics.total_members}</div>
                  </div>
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <div className="text-sm text-gray-500">进行中面试</div>
                    <div className="text-2xl font-bold text-blue-600">{statistics.active_interviews}</div>
                  </div>
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-4">
                    <div className="text-sm text-gray-500">平均分</div>
                    <div className="text-2xl font-bold text-green-600">
                      {scoreTrendData.length > 0
                        ? (scoreTrendData.reduce((acc, item) => acc + item.score, 0) / scoreTrendData.length).toFixed(1)
                        : '0.0'}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                    <h3 className="font-semibold text-gray-900 mb-4">团队平均分趋势</h3>
                    {scoreTrendData.length > 0 ? (
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={scoreTrendData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="date" />
                            <YAxis domain={[0, 10]} />
                            <Tooltip />
                            <Line type="monotone" dataKey="score" stroke="#3b82f6" strokeWidth={2} dot={true} />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="h-64 flex items-center justify-center text-gray-500">
                        暂无数据
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                    <h3 className="font-semibold text-gray-900 mb-4">能力维度分析</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                          <PolarGrid />
                          <PolarAngleAxis dataKey="dimension" />
                          <PolarRadiusAxis angle={30} domain={[0, 10]} />
                          <Radar name="得分" dataKey="score" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.5} />
                        </RadarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold text-gray-900">团队成员</h3>
                    <button
                      onClick={() => setShowInviteModal(true)}
                      className="px-3 py-1 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      + 邀请成员
                    </button>
                  </div>
                  <div className="space-y-3">
                    {members.map((member) => (
                      <div key={member.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blue-400 to-blue-600 flex items-center justify-center text-white font-medium">
                            {member.email?.[0].toUpperCase()}
                          </div>
                          <div>
                            <div className="font-medium text-gray-900">{member.email}</div>
                            <div className="text-sm text-gray-500">
                              加入时间: {member.joined_at?.split('T')[0] || '未知'}
                            </div>
                          </div>
                        </div>
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${member.role === 'admin' ? 'bg-purple-100 text-purple-700' : member.role === 'interviewer' ? 'bg-blue-100 text-blue-700' : 'bg-green-100 text-green-700'}`}
                        >
                          {member.role === 'admin' ? '管理员' : member.role === 'interviewer' ? '面试官' : '候选人'}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
                  <h3 className="font-semibold text-gray-900 mb-4">面试模板</h3>
                  <div className="space-y-3">
                    {templates.length > 0 ? (
                      templates.map((template) => (
                        <div key={template.id} className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 transition-colors cursor-pointer">
                          <div className="flex items-center justify-between">
                            <div>
                              <h4 className="font-medium text-gray-900">{template.name}</h4>
                              <p className="text-sm text-gray-500 mt-1">{template.description || '无描述'}</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm text-gray-500">
                                {template.interview_type === 'technical' ? '技术面试' : template.interview_type === 'behavioral' ? '行为面试' : '通用面试'}
                              </span>
                              <span className="text-xs text-green-600 bg-green-50 px-2 py-1 rounded-full">
                                通过分: {template.passing_score}
                              </span>
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <div className="text-center py-8 text-gray-500">
                        暂无模板，创建模板以标准化面试流程
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">创建新组织</h2>
            <form onSubmit={handleCreateOrg} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">组织名称</label>
                <input
                  type="text"
                  value={newOrg.name}
                  onChange={(e) => setNewOrg({ ...newOrg, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">公司规模</label>
                <select
                  value={newOrg.size}
                  onChange={(e) => setNewOrg({ ...newOrg, size: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">选择规模</option>
                  <option value="1-10">1-10人</option>
                  <option value="11-50">11-50人</option>
                  <option value="51-200">51-200人</option>
                  <option value="201-500">201-500人</option>
                  <option value="500+">500人以上</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">所属行业</label>
                <select
                  value={newOrg.industry}
                  onChange={(e) => setNewOrg({ ...newOrg, industry: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">选择行业</option>
                  <option value="technology">互联网/科技</option>
                  <option value="finance">金融/银行</option>
                  <option value="education">教育/培训</option>
                  <option value="healthcare">医疗/健康</option>
                  <option value="other">其他</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  创建
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showInviteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md">
            <h2 className="text-xl font-semibold text-gray-900 mb-4">邀请成员</h2>
            <form onSubmit={handleInviteMember} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">邮箱地址</label>
                <input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                  placeholder="candidate@example.com"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">角色</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="candidate">候选人</option>
                  <option value="interviewer">面试官</option>
                  <option value="admin">管理员</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowInviteModal(false)}
                  className="px-4 py-2 text-gray-600 hover:text-gray-900 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  发送邀请
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrganizationDashboard;
