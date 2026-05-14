import React, { useState, useEffect } from 'react';
import {
  LayoutGrid, Plus, Download, Upload, Search, Star,
  Settings, LogOut, User, ChevronRight, Database
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { templateApi, DashboardTemplate, TEMPLATE_CATEGORIES } from '../services/templateApi';
import { dataSourceApi } from '../services/api';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';

const TemplatesPage: React.FC = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<DashboardTemplate[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<DashboardTemplate | null>(null);
  const [dataSources, setDataSources] = useState<{ id: string; name: string }[]>([]);
  const [dataSourceMappings, setDataSourceMappings] = useState<Record<string, string>>({});
  const [newDashboardName, setNewDashboardName] = useState('');

  const loadTemplates = async () => {
    setIsLoading(true);
    try {
      const params: any = {};
      if (selectedCategory !== 'all') params.category = selectedCategory;
      const response = await templateApi.getTemplates({ ...params, pageSize: 100 });
      setTemplates(response.data.items || []);
    } catch {
      toast.error('加载模板失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadTemplates();
  }, [selectedCategory]);

  const filteredTemplates = templates.filter((t) =>
    t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleUseTemplate = async (template: DashboardTemplate) => {
    setSelectedTemplate(template);
    setNewDashboardName(`${template.name} - ${new Date().toLocaleDateString()}`);

    try {
      const dsRes = await dataSourceApi.getAll();
      setDataSources(dsRes.data || []);
      setDataSourceMappings({});
      setShowImportModal(true);
    } catch {
      toast.error('加载数据源失败');
    }
  };

  const confirmImport = async () => {
    if (!selectedTemplate) return;

    try {
      const result = await templateApi.importTemplate(selectedTemplate.id, {
        name: newDashboardName,
        dataSourceMappings,
        syncEnabled: false,
      });
      toast.success('看板已创建');
      setShowImportModal(false);
      navigate(`/dashboard/${result.data.dashboardId}`);
    } catch {
      toast.error('创建失败');
    }
  };

  const getCategoryInfo = (category: string) => {
    return TEMPLATE_CATEGORIES.find((c) => c.id === category) || { name: category, icon: '📋' };
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <LayoutGrid className="w-8 h-8 text-purple-600" />
              <h1 className="text-xl font-bold text-gray-900">模板市场</h1>
            </div>

            <div className="flex items-center gap-4">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  placeholder="搜索模板..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-blue-600" />
                </div>
                <span className="text-gray-700 hidden sm:inline">{user?.name}</span>
              </div>

              <button
                onClick={logout}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex gap-6">
          <aside className="w-56 flex-shrink-0">
            <div className="bg-white rounded-xl border border-gray-200 p-4">
              <h3 className="font-medium text-gray-700 mb-3">分类</h3>
              <div className="space-y-1">
                <button
                  onClick={() => setSelectedCategory('all')}
                  className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition ${selectedCategory === 'all' ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-50'}`}
                >
                  <span>📋</span>
                  <span>全部模板</span>
                </button>
                {TEMPLATE_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-left transition ${selectedCategory === cat.id ? 'bg-purple-100 text-purple-700' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    <span>{cat.icon}</span>
                    <span>{cat.name}</span>
                  </button>
                ))}
              </div>
            </div>
          </aside>

          <div className="flex-1">
            <div className="mb-6">
              <h2 className="text-xl font-bold text-gray-900">
                {selectedCategory === 'all' ? '全部模板' : getCategoryInfo(selectedCategory).name}
              </h2>
              <p className="text-gray-500 mt-1">
                共 {filteredTemplates.length} 个模板
              </p>
            </div>

            {isLoading ? (
              <div className="flex items-center justify-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
              </div>
            ) : filteredTemplates.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-xl border border-gray-200">
                <LayoutGrid className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">暂无模板</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredTemplates.map((template) => {
                  const category = getCategoryInfo(template.category);
                  return (
                    <div
                      key={template.id}
                      className="bg-white rounded-xl border border-gray-200 hover:border-purple-300 hover:shadow-lg transition-all overflow-hidden"
                    >
                      <div className="h-40 bg-gradient-to-br from-purple-50 to-blue-50 flex items-center justify-center relative">
                        <span className="text-6xl">{category.icon}</span>
                        {template.isPreset && (
                          <span className="absolute top-3 left-3 px-2 py-1 bg-purple-600 text-white text-xs rounded-full">
                            官方
                          </span>
                        )}
                      </div>
                      <div className="p-4">
                        <div className="flex items-start justify-between">
                          <div>
                            <h3 className="font-semibold text-gray-900">{template.name}</h3>
                            <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                              {template.description || '暂无描述'}
                            </p>
                          </div>
                          <div className="flex items-center gap-0.5">
                            <Star className="w-4 h-4 text-yellow-400 fill-yellow-400" />
                            <span className="text-sm text-gray-500">{template.rating || 0}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between mt-4 text-sm">
                          <span className="text-gray-400">
                            {template.usageCount || 0} 次使用
                          </span>
                          <button
                            onClick={() => handleUseTemplate(template)}
                            className="flex items-center gap-1 px-3 py-1.5 bg-purple-100 text-purple-700 rounded-lg hover:bg-purple-200 transition"
                          >
                            <Plus className="w-4 h-4" />
                            使用
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </main>

      {showImportModal && selectedTemplate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-lg">
            <div className="p-6 border-b border-gray-200">
              <h3 className="text-lg font-bold text-gray-900">使用模板</h3>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">新看板名称</label>
                <input
                  type="text"
                  value={newDashboardName}
                  onChange={(e) => setNewDashboardName(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                />
              </div>

              <div className="bg-purple-50 rounded-lg p-4">
                <h4 className="font-medium text-purple-800 mb-2">模板信息</h4>
                <p className="text-sm text-purple-700">{selectedTemplate.name}</p>
                <p className="text-sm text-purple-600 mt-1">{selectedTemplate.description}</p>
              </div>

              {selectedTemplate.templateData?.dataSourceReferences?.length > 0 && dataSources.length > 0 && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">数据源映射</label>
                  <p className="text-xs text-gray-500 mb-3">
                    模板引用了数据源，请选择您系统中的数据源进行映射
                  </p>
                  <div className="space-y-2">
                    {selectedTemplate.templateData.dataSourceReferences.map((ref: { dataSourceId: string }, idx: number) => (
                      <div key={idx} className="flex items-center gap-2">
                        <Database className="w-4 h-4 text-gray-400" />
                        <span className="text-sm text-gray-600 flex-1">模板数据源 #{idx + 1}</span>
                        <select
                          value={dataSourceMappings[ref.dataSourceId] || ''}
                          onChange={(e) => setDataSourceMappings({
                            ...dataSourceMappings,
                            [ref.dataSourceId]: e.target.value
                          })}
                          className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
                        >
                          <option value="">请选择数据源</option>
                          {dataSources.map((ds) => (
                            <option key={ds.id} value={ds.id}>{ds.name}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => setShowImportModal(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900"
              >
                取消
              </button>
              <button
                onClick={confirmImport}
                className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700"
              >
                创建看板
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TemplatesPage;
