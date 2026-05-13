import React, { useState, useEffect } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { approvalApi, teamApi } from '../services/api';
import type { ApprovalFlow, ApprovalNode, TeamMember } from '../types';

interface ApprovalFlowConfigProps {
  formId: string;
  teamId: string;
}

const ApprovalFlowConfig: React.FC<ApprovalFlowConfigProps> = ({ formId, teamId }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flow, setFlow] = useState<ApprovalFlow | null>(null);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [isEnabled, setIsEnabled] = useState(false);
  const [nodes, setNodes] = useState<ApprovalNode[]>([]);

  useEffect(() => {
    loadFlow();
    loadTeamMembers();
  }, [formId, teamId]);

  const loadFlow = async () => {
    setLoading(true);
    try {
      const response = await approvalApi.getApprovalFlow(formId);
      if (response.data.success && response.data.data?.flow) {
        setFlow(response.data.data.flow);
        setIsEnabled(response.data.data.flow.isEnabled);
        setNodes(response.data.data.flow.nodes || []);
      }
    } catch (error) {
      setIsEnabled(false);
      setNodes([]);
    } finally {
      setLoading(false);
    }
  };

  const loadTeamMembers = async () => {
    try {
      const response = await teamApi.getMembers(teamId);
      if (response.data.success) {
        setTeamMembers(response.data.data.members || []);
      }
    } catch (error) {
      console.error('Failed to load team members:', error);
    }
  };

  const addNode = () => {
    const newLevel = nodes.length + 1;
    const newNode: any = {
      id: uuidv4(),
      level: newLevel,
      nodeType: 'approver',
      approverType: 'user',
      position: nodes.length,
      timeoutHours: 72,
      timeoutAction: 'auto_pass',
    };
    setNodes([...nodes, newNode]);
  };

  const removeNode = (index: number) => {
    const newNodes = nodes.filter((_, i) => i !== index);
    setNodes(newNodes.map((n, i) => ({ ...n, level: i + 1, position: i })));
  };

  const updateNode = (index: number, updates: Partial<ApprovalNode>) => {
    const newNodes = [...nodes];
    newNodes[index] = { ...newNodes[index], ...updates };
    setNodes(newNodes);
  };

  const saveFlow = async () => {
    setSaving(true);
    try {
      const flowData = {
      name: '默认审批流程',
      isEnabled,
      nodes,
    };

      if (flow) {
        await approvalApi.updateApprovalFlow(formId, flowData);
      } else {
        await approvalApi.createApprovalFlow(formId, flowData);
      }

      await loadFlow();
      alert('审批流程已保存');
    } catch (error) {
      alert('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  };

  const deleteFlow = async () => {
    if (!confirm('确定要删除审批流程吗？')) return;

    try {
      await approvalApi.deleteApprovalFlow(formId);
      setFlow(null);
      setIsEnabled(false);
      setNodes([]);
    } catch (error) {
      alert('删除失败，请重试');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-medium text-gray-900">审批流程配置</h3>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={isEnabled}
            onChange={(e) => setIsEnabled(e.target.checked)}
            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
          />
          <span className="text-sm text-gray-700">启用审批</span>
        </label>
      </div>

      {isEnabled && (
        <>
          <div className="space-y-4">
            {nodes.length === 0 ? (
              <div className="text-center py-8 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
                <p className="text-gray-500 mb-4">暂无审批节点</p>
                <button
                  type="button"
                  onClick={addNode}
                  className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  添加审批节点
                </button>
              </div>
            ) : (
              nodes.map((node, index) => (
                <div
                  key={node.id}
                  className="bg-gray-50 rounded-lg p-4 border border-gray-200"
                >
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="text-sm font-medium text-gray-700">
                      第 {index + 1} 级审批
                    </h4>
                    <button
                      type="button"
                      onClick={() => removeNode(index)}
                      className="text-red-600 hover:text-red-700 text-sm"
                    >
                      删除
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        审批人类型
                      </label>
                      <select
                        value={node.approverType || 'user'}
                        onChange={(e) =>
                          updateNode(index, {
                            approverType: e.target.value as any,
                            approverId: undefined,
                            approverRole: undefined,
                          })}
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="user">指定用户</option>
                        <option value="role">指定角色</option>
                        <option value="creator">表单创建者</option>
                      </select>
                    </div>

                    {node.approverType === 'user' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          选择审批人
                        </label>
                        <select
                          value={node.approverId || ''}
                          onChange={(e) =>
                            updateNode(index, { approverId: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                        >
                          <option value="">请选择</option>
                          {teamMembers.map((member) => (
                            <option key={member.id} value={member.userId}>
                              {member.user?.name} ({member.role})
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {node.approverType === 'role' && (
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1">
                          选择角色
                        </label>
                        <select
                          value={node.approverRole || ''}
                          onChange={(e) =>
                            updateNode(index, { approverRole: e.target.value })
                          }
                          className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                        >
                          <option value="">请选择</option>
                          <option value="admin">团队管理员</option>
                          <option value="editor">编辑者</option>
                          <option value="viewer">查看者</option>
                        </select>
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        超时时间 (小时)
                      </label>
                      <input
                        type="number"
                        value={node.timeoutHours || 72}
                        onChange={(e) =>
                          updateNode(index, { timeoutHours: parseInt(e.target.value) })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1">
                        超时处理
                      </label>
                      <select
                        value={node.timeoutAction || 'auto_pass'}
                        onChange={(e) =>
                          updateNode(index, { timeoutAction: e.target.value as any })
                        }
                        className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                      >
                        <option value="auto_pass">自动通过</option>
                        <option value="auto_reject">自动驳回</option>
                        <option value="notify">仅通知</option>
                      </select>
                    </div>
                  </div>
                </div>
              ))
            )}

            {nodes.length > 0 && (
              <button
                type="button"
                onClick={addNode}
                className="w-full py-2 border-2 border-dashed border-gray-300 rounded-md text-gray-600 hover:border-blue-400 hover:text-blue-600 transition-colors"
              >
                + 添加审批节点
              </button>
            )}
          </div>
        </>
      )}

      <div className="flex gap-3 pt-4 border-t">
        <button
          type="button"
          onClick={saveFlow}
          disabled={saving}
          className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
        >
          {saving ? '保存中...' : '保存配置'}
        </button>
        {flow && (
          <button
            type="button"
            onClick={deleteFlow}
            className="px-4 py-2 border border-red-300 text-red-600 rounded-md hover:bg-red-50"
          >
            删除流程
          </button>
        )}
      </div>
    </div>
  );
};

export default ApprovalFlowConfig;
