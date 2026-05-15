import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Play, GitBranch, FileCode } from 'lucide-react';
import { workflowApi } from '../services/api';

const Workflows: React.FC = () => {
  const [workflows, setWorkflows] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadWorkflows();
  }, []);

  const loadWorkflows = async () => {
    try {
      const response = await workflowApi.list();
      setWorkflows(response.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load workflows:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTrigger = async (id: number) => {
    try {
      await workflowApi.trigger(id);
      alert('工作流已触发');
    } catch (error) {
      alert('触发失败');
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
        <h1 className="text-2xl font-bold text-gray-800">工作流编排</h1>
        <Link
          to="/workflows/new"
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus size={20} />
          <span>新建工作流</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {workflows.map((workflow: any) => (
          <div key={workflow.id} className="bg-white rounded-xl shadow-sm p-6 hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between">
              <div className="flex items-center space-x-3">
                <div className="bg-purple-100 p-3 rounded-lg">
                  <GitBranch size={24} className="text-purple-600" />
                </div>
                <div>
                  <Link to={`/workflows/${workflow.id}`} className="font-semibold text-gray-800 hover:text-blue-600">
                    {workflow.name}
                  </Link>
                  <p className="text-sm text-gray-500">版本: {workflow.version}</p>
                </div>
              </div>
              <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                workflow.status === 'published' ? 'bg-green-100 text-green-800' : 'bg-yellow-100 text-yellow-800'
              }`}>
                {workflow.status === 'published' ? '已发布' : '草稿'}
              </span>
            </div>
            
            <p className="text-gray-500 text-sm mt-4 mb-4">
              {workflow.description || '暂无描述'}
            </p>

            <div className="flex items-center justify-between pt-4 border-t border-gray-100">
              <span className="text-sm text-gray-500">
                创建于: {new Date(workflow.created_at).toLocaleDateString()}
              </span>
              {workflow.status === 'published' && (
                <button
                  onClick={() => handleTrigger(workflow.id)}
                  className="flex items-center space-x-1 px-3 py-1.5 bg-green-600 text-white text-sm rounded-lg hover:bg-green-700"
                >
                  <Play size={14} />
                  <span>触发</span>
                </button>
              )}
            </div>
          </div>
        ))}

        {workflows.length === 0 && (
          <div className="col-span-full text-center py-12">
            <FileCode size={48} className="mx-auto text-gray-300 mb-4" />
            <p className="text-gray-500">暂无工作流，点击右上角创建第一个工作流</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Workflows;
