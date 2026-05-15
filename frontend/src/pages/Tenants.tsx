import React, { useState, useEffect } from 'react';
import { Building2, Plus, Trash2, Users, BarChart3, Clock } from 'lucide-react';
import { tenantApi } from '../services/api';

const Tenants: React.FC = () => {
  const [tenants, setTenants] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    loadTenants();
  }, []);

  const loadTenants = async () => {
    try {
      const response = await tenantApi.list();
      setTenants(response.data.data || []);
    } catch (error) {
      console.error('Failed to load tenants:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadStats = async (id: number) => {
    try {
      const response = await tenantApi.getStats(id);
      return response.data.data;
    } catch (error) {
      console.error('Failed to load tenant stats:', error);
      return null;
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">租户管理</h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus size={20} />
          <span>新建租户</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {tenants.map((tenant: any) => (
          <div key={tenant.id} className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className="bg-blue-100 p-3 rounded-lg">
                  <Building2 size={24} className="text-blue-600" />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">{tenant.name}</h3>
                  <p className="text-sm text-gray-500">ID: {tenant.id}</p>
                </div>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                tenant.status === 'active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
              }`}>
                {tenant.status === 'active' ? '活跃' : '禁用'}
              </span>
            </div>

            {tenant.contact_email && (
              <p className="text-sm text-gray-600 mb-4">
                联系人: {tenant.contact_email}
              </p>
            )}

            <div className="grid grid-cols-3 gap-3 pt-4 border-t border-gray-100">
              <div className="text-center">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-1">
                  <BarChart3 size={16} className="text-blue-600" />
                </div>
                <p className="text-lg font-semibold text-gray-800">-</p>
                <p className="text-xs text-gray-500">任务数</p>
              </div>
              <div className="text-center">
                <div className="w-8 h-8 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-1">
                  <Users size={16} className="text-green-600" />
                </div>
                <p className="text-lg font-semibold text-gray-800">-</p>
                <p className="text-xs text-gray-500">用户数</p>
              </div>
              <div className="text-center">
                <div className="w-8 h-8 bg-orange-100 rounded-full flex items-center justify-center mx-auto mb-1">
                  <Clock size={16} className="text-orange-600" />
                </div>
                <p className="text-lg font-semibold text-gray-800">-</p>
                <p className="text-xs text-gray-500">Worker数</p>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 flex justify-end space-x-2">
              <button className="px-3 py-1.5 text-sm bg-blue-100 text-blue-700 rounded-lg hover:bg-blue-200">
                查看详情
              </button>
              <button className="px-3 py-1.5 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
                配额管理
              </button>
            </div>
          </div>
        ))}

        {tenants.length === 0 && (
          <div className="col-span-full text-center py-12">
            <Building2 size={48} className="mx-auto text-gray-300 mb-4" />
            <p className="text-gray-500">暂无租户</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Tenants;
