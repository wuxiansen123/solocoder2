import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Plus, Database, RefreshCw, Play, Trash2, Edit2, Eye } from 'lucide-react';
import { dataSourceApi } from '../services/api';
import { DataSource, DataSourceFormData, QueryResult } from '../types';
import toast from 'react-hot-toast';

export const DataSourcesPage: React.FC = () => {
  const [dataSources, setDataSources] = useState<DataSource[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingDataSource, setEditingDataSource] = useState<DataSource | null>(null);
  const [selectedDataSource, setSelectedDataSource] = useState<DataSource | null>(null);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [sqlQuery, setSqlQuery] = useState('SELECT * FROM your_table LIMIT 100');
  const [isQueryLoading, setIsQueryLoading] = useState(false);

  const [formData, setFormData] = useState<DataSourceFormData>({
    name: '',
    type: 'postgresql',
    host: 'localhost',
    port: 5432,
    database: '',
    username: '',
    password: '',
  });

  const loadDataSources = async () => {
    try {
      const response = await dataSourceApi.getAll();
      setDataSources(response.data);
    } catch {
      toast.error('加载数据源失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDataSources();
  }, []);

  const handleSubmit = async () => {
    try {
      if (editingDataSource) {
        await dataSourceApi.update(editingDataSource.id, formData);
        toast.success('数据源更新成功');
      } else {
        await dataSourceApi.create(formData);
        toast.success('数据源创建成功');
      }
      setShowModal(false);
      setEditingDataSource(null);
      loadDataSources();
      resetForm();
    } catch {
      toast.error('保存数据源失败');
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确定要删除这个数据源吗？')) return;

    try {
      await dataSourceApi.delete(id);
      toast.success('数据源已删除');
      loadDataSources();
    } catch {
      toast.error('删除数据源失败');
    }
  };

  const handleTestConnection = async (id: string) => {
    try {
      const result = await dataSourceApi.testConnection(id);
      if (result.data.success) {
        toast.success('连接测试成功');
      } else {
        toast.error('连接测试失败: ' + result.data.error);
      }
    } catch {
      toast.error('连接测试失败');
    }
  };

  const handleEdit = (ds: DataSource) => {
    setEditingDataSource(ds);
    setFormData({
      name: ds.name,
      type: ds.type,
      host: ds.host,
      port: ds.port,
      database: ds.database,
      username: ds.username,
      password: '',
    });
    setShowModal(true);
  };

  const resetForm = () => {
    setFormData({
      name: '',
      type: 'postgresql',
      host: 'localhost',
      port: 5432,
      database: '',
      username: '',
      password: '',
    });
  };

  const handleExecuteQuery = async () => {
    if (!selectedDataSource) return;

    setIsQueryLoading(true);
    try {
      const result = await dataSourceApi.executeQuery(selectedDataSource.id, sqlQuery);
      setQueryResult(result.data);
    } catch {
      toast.error('查询执行失败');
    } finally {
      setIsQueryLoading(false);
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      postgresql: 'PostgreSQL',
      mysql: 'MySQL',
      clickhouse: 'ClickHouse',
    };
    return labels[type] || type;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-4">
              <Link
                to="/"
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
              <div className="flex items-center gap-3">
                <Database className="w-8 h-8 text-blue-600" />
                <h1 className="text-xl font-bold text-gray-900">数据源管理</h1>
              </div>
            </div>

            <button
              onClick={() => {
                setEditingDataSource(null);
                resetForm();
                setShowModal(true);
              }}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              <Plus className="w-5 h-5" />
              新建数据源
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">数据源列表</h2>
            
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
              </div>
            ) : dataSources.length === 0 ? (
              <div className="text-center py-8 bg-white rounded-lg border border-gray-200">
                <Database className="w-12 h-12 text-gray-300 mx-auto mb-2" />
                <p className="text-gray-500 text-sm">暂无数据源</p>
              </div>
            ) : (
              <div className="space-y-2">
                {dataSources.map((ds) => (
                  <div
                    key={ds.id}
                    onClick={() => setSelectedDataSource(ds)}
                    className={`p-4 bg-white rounded-lg border cursor-pointer hover:border-blue-300 transition ${
                      selectedDataSource?.id === ds.id
                        ? 'border-blue-500 bg-blue-50'
                        : 'border-gray-200'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-medium text-gray-900">{ds.name}</h3>
                        <p className="text-sm text-gray-500">
                          {getTypeLabel(ds.type)} - {ds.host}:{ds.port}/{ds.database}
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleTestConnection(ds.id);
                          }}
                          className="p-1 text-gray-400 hover:text-blue-600"
                          title="测试连接"
                        >
                          <Play className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleEdit(ds);
                          }}
                          className="p-1 text-gray-400 hover:text-blue-600"
                          title="编辑"
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(ds.id);
                          }}
                          className="p-1 text-gray-400 hover:text-red-600"
                          title="删除"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-2">
            {selectedDataSource ? (
              <div className="bg-white rounded-lg border border-gray-200 p-6">
                <h2 className="text-lg font-semibold text-gray-900 mb-4">
                  查询编辑器 - {selectedDataSource.name}
                </h2>

                <div className="mb-4">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    SQL 查询
                  </label>
                  <textarea
                    value={sqlQuery}
                    onChange={(e) => setSqlQuery(e.target.value)}
                    className="w-full h-32 px-3 py-2 border border-gray-300 rounded-lg font-mono text-sm"
                    placeholder="输入 SQL 查询语句..."
                  />
                  <p className="text-xs text-gray-500 mt-1">
                    支持参数格式: {'{{variable}}'}
                  </p>
                </div>

                <button
                  onClick={handleExecuteQuery}
                  disabled={isQueryLoading}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
                >
                  {isQueryLoading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Play className="w-4 h-4" />
                  )}
                  执行查询
                </button>

                {queryResult && (
                  <div className="mt-6">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="text-sm font-medium text-gray-700">
                        查询结果 ({queryResult.totalCount} 条记录)
                      </h3>
                    </div>
                    <div className="max-h-96 overflow-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-gray-50 sticky top-0">
                          <tr>
                            {queryResult.columns.map((col) => (
                              <th key={col} className="px-3 py-2 text-left font-medium text-gray-700">
                                {col}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {queryResult.rows.slice(0, 100).map((row, idx) => (
                            <tr key={idx}>
                              {queryResult.columns.map((col) => (
                                <td key={col} className="px-3 py-2 text-gray-600">
                                  {String(row[col])}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-white rounded-lg border border-gray-200 p-12 text-center">
                <Database className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">选择一个数据源来编写和执行查询</p>
              </div>
            )}
          </div>
        </div>
      </main>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-lg mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">
              {editingDataSource ? '编辑数据源' : '新建数据源'}
            </h3>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">名称</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  placeholder="生产数据库"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">类型</label>
                <select
                  value={formData.type}
                  onChange={(e) =>
                    setFormData({ ...formData, type: e.target.value as 'postgresql' | 'mysql' | 'clickhouse' })
                  }
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                >
                  <option value="postgresql">PostgreSQL</option>
                  <option value="mysql">MySQL</option>
                  <option value="clickhouse">ClickHouse</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">主机</label>
                  <input
                    type="text"
                    value={formData.host}
                    onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">端口</label>
                  <input
                    type="number"
                    value={formData.port}
                    onChange={(e) =>
                      setFormData({ ...formData, port: parseInt(e.target.value) || 5432 })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">数据库</label>
                <input
                  type="text"
                  value={formData.database}
                  onChange={(e) => setFormData({ ...formData, database: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">用户名</label>
                  <input
                    type="text"
                    value={formData.username}
                    onChange={(e) =>
                      setFormData({ ...formData, username: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">密码</label>
                  <input
                    type="password"
                    value={formData.password}
                    onChange={(e) =>
                      setFormData({ ...formData, password: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3 mt-6">
              <button
                onClick={() => setShowModal(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900"
              >
                取消
              </button>
              <button
                onClick={handleSubmit}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataSourcesPage;
