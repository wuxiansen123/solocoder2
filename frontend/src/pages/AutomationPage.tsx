import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { automationApi } from '../services/api';
import {
  AutomationRule,
  TriggerType,
  RuleCondition,
  RuleAction,
  ConditionType,
  ActionType,
} from '../types';

const triggerTypeLabels: Record<TriggerType, string> = {
  card_created: '卡片创建时',
  card_moved: '卡片移动时',
  card_due: '卡片到期时',
  card_updated: '卡片更新时',
  member_added: '成员加入时',
};

const conditionTypeLabels: Record<ConditionType, string> = {
  card_has_tag: '卡片有标签',
  card_no_tag: '卡片无标签',
  card_priority_is: '优先级是',
  card_priority_is_not: '优先级不是',
  card_assignee_is: '负责人是',
  card_assignee_is_not: '负责人不是',
  card_moved_from: '从某列移出',
  card_moved_to: '移入某列',
  card_title_contains: '标题包含',
  card_description_contains: '描述包含',
};

const actionTypeLabels: Record<ActionType, string> = {
  move_card: '移动卡片',
  assign_to: '分配负责人',
  add_tag: '添加标签',
  remove_tag: '移除标签',
  set_priority: '设置优先级',
  set_due_date: '设置截止日期',
  send_notification: '发送通知',
};

const AutomationPage: React.FC = () => {
  const { boardId, teamId } = useParams<{ boardId?: string; teamId?: string }>();
  const [rules, setRules] = useState<AutomationRule[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [isEnabled, setIsEnabled] = useState(true);
  const [priority, setPriority] = useState(50);
  const [triggerType, setTriggerType] = useState<TriggerType>('card_created');
  const [conditions, setConditions] = useState<RuleCondition[]>([]);
  const [actions, setActions] = useState<RuleAction[]>([]);

  const [newConditionType, setNewConditionType] = useState<ConditionType>('card_has_tag');
  const [newConditionValue, setNewConditionValue] = useState('');
  const [newActionType, setNewActionType] = useState<ActionType>('move_card');
  const [newActionConfig, setNewActionConfig] = useState('');

  useEffect(() => {
    loadRules();
  }, [boardId, teamId]);

  const loadRules = async () => {
    try {
      let response;
      if (boardId) {
        response = await automationApi.getBoardRules(boardId);
      } else if (teamId) {
        response = await automationApi.getTeamRules(teamId);
      }

      if (response?.data.success && response.data.data?.rules) {
        setRules(response.data.data.rules);
      }
    } catch (error) {
      console.error('Failed to load rules:', error);
    }
  };

  const openCreateModal = () => {
    setEditingRule(null);
    resetForm();
    setShowModal(true);
  };

  const openEditModal = (rule: AutomationRule) => {
    setEditingRule(rule);
    setName(rule.name);
    setDescription(rule.description || '');
    setIsEnabled(rule.isEnabled);
    setPriority(rule.priority);
    setTriggerType(rule.triggerType);
    setConditions(rule.conditions);
    setActions(rule.actions);
    setShowModal(true);
  };

  const resetForm = () => {
    setName('');
    setDescription('');
    setIsEnabled(true);
    setPriority(50);
    setTriggerType('card_created');
    setConditions([]);
    setActions([]);
    setNewConditionType('card_has_tag');
    setNewConditionValue('');
    setNewActionType('move_card');
    setNewActionConfig('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      if (editingRule) {
        const response = await automationApi.updateRule(editingRule.id, {
          name,
          description,
          isEnabled,
          priority,
          triggerType,
          conditions,
          actions,
        });

        if (response.data.success) {
          loadRules();
        }
      } else {
        const response = await automationApi.createRule({
          teamId,
          boardId,
          name,
          description,
          isEnabled,
          priority,
          triggerType,
          conditions,
          actions,
        });

        if (response.data.success) {
          loadRules();
        }
      }

      setShowModal(false);
      resetForm();
    } catch (error) {
      console.error('Failed to save rule:', error);
      alert('保存规则失败');
    }
  };

  const handleDelete = async (ruleId: string) => {
    if (!confirm('确定要删除此规则吗？')) return;

    try {
      await automationApi.deleteRule(ruleId);
      loadRules();
    } catch (error) {
      console.error('Failed to delete rule:', error);
    }
  };

  const toggleRuleEnabled = async (rule: AutomationRule) => {
    try {
      await automationApi.updateRule(rule.id, { isEnabled: !rule.isEnabled });
      loadRules();
    } catch (error) {
      console.error('Failed to toggle rule:', error);
    }
  };

  const addCondition = () => {
    if (!newConditionValue.trim()) return;

    const values = newConditionValue
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v.length > 0);

    if (values.length === 0) return;

    setConditions((prev) => [
      ...prev,
      { type: newConditionType, values },
    ]);

    setNewConditionValue('');
  };

  const removeCondition = (index: number) => {
    setConditions((prev) => prev.filter((_, i) => i !== index));
  };

  const addAction = () => {
    let config: Record<string, unknown> = {};

    try {
      config = newActionConfig
        ? JSON.parse(newActionConfig)
        : {};
    } catch {
      config = { value: newActionConfig };
    }

    setActions((prev) => [
      ...prev,
      { type: newActionType, config },
    ]);

    setNewActionConfig('');
  };

  const removeAction = (index: number) => {
    setActions((prev) => prev.filter((_, i) => i !== index));
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <Link
                to={boardId ? `/boards/${boardId}` : `/teams/${teamId}`}
                className="text-blue-600 hover:text-blue-500"
              >
                ← 返回
              </Link>
              <h1 className="text-2xl font-bold text-gray-900">自动化规则</h1>
            </div>
            <button onClick={openCreateModal} className="btn btn-primary">
              + 新建规则
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {rules.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <div className="text-6xl mb-4">⚙️</div>
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              暂无自动化规则
            </h3>
            <p className="text-gray-500 mb-4">
              创建自动化规则来减少重复操作
            </p>
            <button onClick={openCreateModal} className="btn btn-primary">
              创建第一个规则
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {rules.map((rule) => (
              <div
                key={rule.id}
                className="bg-white rounded-lg shadow p-6"
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1">
                    <div className="flex items-center space-x-3">
                      <h3 className="text-lg font-medium text-gray-900">
                        {rule.name}
                      </h3>
                      <span
                        className={`px-2 py-0.5 text-xs rounded-full ${
                          rule.isEnabled
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-500'
                        }`}
                      >
                        {rule.isEnabled ? '已启用' : '已禁用'}
                      </span>
                      <span className="text-xs text-gray-400">
                        优先级: {rule.priority}
                      </span>
                    </div>

                    {rule.description && (
                      <p className="text-sm text-gray-500 mt-1">
                        {rule.description}
                      </p>
                    )}

                    <div className="mt-3 space-y-2">
                      <div className="text-sm">
                        <span className="font-medium text-gray-700">触发: </span>
                        <span className="text-gray-600">
                          {triggerTypeLabels[rule.triggerType]}
                        </span>
                      </div>

                      {rule.conditions.length > 0 && (
                        <div className="text-sm">
                          <span className="font-medium text-gray-700">
                            条件:{' '}
                          </span>
                          <span className="text-gray-600">
                            {rule.conditions.length} 个条件
                          </span>
                        </div>
                      )}

                      <div className="text-sm">
                        <span className="font-medium text-gray-700">动作: </span>
                        <span className="text-gray-600">
                          {rule.actions.map((a) => actionTypeLabels[a.type]).join(', ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex space-x-2 ml-4">
                    <button
                      onClick={() => toggleRuleEnabled(rule)}
                      className={`btn text-sm ${
                        rule.isEnabled
                          ? 'bg-gray-200 hover:bg-gray-300 text-gray-700'
                          : 'bg-green-100 hover:bg-green-200 text-green-700'
                      }`}
                    >
                      {rule.isEnabled ? '禁用' : '启用'}
                    </button>
                    <button
                      onClick={() => openEditModal(rule)}
                      className="btn btn-secondary text-sm"
                    >
                      编辑
                    </button>
                    <button
                      onClick={() => handleDelete(rule.id)}
                      className="btn bg-red-100 hover:bg-red-200 text-red-700 text-sm"
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b">
              <h2 className="text-xl font-semibold">
                {editingRule ? '编辑规则' : '创建规则'}
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    规则名称
                  </label>
                  <input
                    type="text"
                    className="input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>

                <div className="col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    描述（可选）
                  </label>
                  <textarea
                    className="input h-20"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    触发事件
                  </label>
                  <select
                    className="input"
                    value={triggerType}
                    onChange={(e) =>
                      setTriggerType(e.target.value as TriggerType)
                    }
                  >
                    {(Object.keys(triggerTypeLabels) as TriggerType[]).map(
                      (type) => (
                        <option key={type} value={type}>
                          {triggerTypeLabels[type]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    优先级（1-100，越小越高）
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    className="input"
                    value={priority}
                    onChange={(e) => setPriority(parseInt(e.target.value, 10) || 50)}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    条件（所有条件需同时满足）
                  </label>
                </div>

                <div className="flex space-x-2 mb-3">
                  <select
                    className="input flex-1"
                    value={newConditionType}
                    onChange={(e) =>
                      setNewConditionType(e.target.value as ConditionType)
                    }
                  >
                    {(Object.keys(conditionTypeLabels) as ConditionType[]).map(
                      (type) => (
                        <option key={type} value={type}>
                          {conditionTypeLabels[type]}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    className="input flex-1"
                    placeholder="值（多个用逗号分隔）"
                    value={newConditionValue}
                    onChange={(e) => setNewConditionValue(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={addCondition}
                    className="btn btn-secondary"
                  >
                    添加
                  </button>
                </div>

                {conditions.length > 0 && (
                  <div className="space-y-2">
                    {conditions.map((cond, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2 bg-gray-50 rounded"
                      >
                        <span className="text-sm">
                          {conditionTypeLabels[cond.type]}:{' '}
                          {cond.values?.join(', ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeCondition(index)}
                          className="text-red-500 hover:text-red-700"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="block text-sm font-medium text-gray-700">
                    动作（按顺序执行）
                  </label>
                </div>

                <div className="flex space-x-2 mb-3">
                  <select
                    className="input flex-1"
                    value={newActionType}
                    onChange={(e) =>
                      setNewActionType(e.target.value as ActionType)
                    }
                  >
                    {(Object.keys(actionTypeLabels) as ActionType[]).map(
                      (type) => (
                        <option key={type} value={type}>
                          {actionTypeLabels[type]}
                        </option>
                      )
                    )}
                  </select>
                  <input
                    type="text"
                    className="input flex-1"
                    placeholder="配置（JSON格式）"
                    value={newActionConfig}
                    onChange={(e) => setNewActionConfig(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={addAction}
                    className="btn btn-secondary"
                  >
                    添加
                  </button>
                </div>

                {actions.length > 0 && (
                  <div className="space-y-2">
                    {actions.map((action, index) => (
                      <div
                        key={index}
                        className="flex items-center justify-between p-2 bg-blue-50 rounded"
                      >
                        <span className="text-sm">
                          {index + 1}. {actionTypeLabels[action.type]}
                          {action.config && (
                            <span className="text-gray-500">
                              {' '}
                              - {JSON.stringify(action.config)}
                            </span>
                          )}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeAction(index)}
                          className="text-red-500 hover:text-red-700"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="isEnabled"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                />
                <label
                  htmlFor="isEnabled"
                  className="ml-2 text-sm text-gray-700"
                >
                  启用此规则
                </label>
              </div>

              <div className="flex justify-end space-x-3 pt-4 border-t">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="btn btn-secondary"
                >
                  取消
                </button>
                <button type="submit" className="btn btn-primary">
                  {editingRule ? '保存修改' : '创建规则'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AutomationPage;
