import React, { useState, useEffect, useCallback } from 'react';
import { Clock, RotateCcw, GitCompare, ChevronRight, ArrowLeft, Check, X, User, FileText } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { DocumentVersion } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { LoadingSpinner } from '../ui/LoadingSpinner';

interface VersionHistoryProps {
  documentId: string;
  onClose: () => void;
  onRestore: (versionId: string) => void;
}

export function VersionHistory({ documentId, onClose, onRestore }: VersionHistoryProps) {
  const [versions, setVersions] = useState<DocumentVersion[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedVersion, setSelectedVersion] = useState<DocumentVersion | null>(null);
  const [showCompare, setShowCompare] = useState(false);
  const [compareVersions, setCompareVersions] = useState<{ left: string | null; right: string | null }>({
    left: null,
    right: null
  });
  const [comparing, setComparing] = useState(false);
  const [diffResult, setDiffResult] = useState<any>(null);
  const [restoring, setRestoring] = useState(false);

  const fetchVersions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/documents/${documentId}/versions?limit=50`);
      if (res.data.success) {
        setVersions(res.data.data.versions || []);
      }
    } catch (error) {
      console.error('获取版本历史失败:', error);
    } finally {
      setLoading(false);
    }
  }, [documentId]);

  useEffect(() => {
    fetchVersions();
  }, [fetchVersions]);

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return date.toLocaleString('zh-CN');
  };

  const handleCompare = async () => {
    if (!compareVersions.left || !compareVersions.right) return;

    setComparing(true);
    try {
      const res = await apiClient.get(
        `/documents/${documentId}/versions/compare?leftVersionId=${compareVersions.left}&rightVersionId=${compareVersions.right}`
      );
      if (res.data.success) {
        setDiffResult(res.data.data);
        setShowCompare(true);
      }
    } catch (error) {
      console.error('对比版本失败:', error);
    } finally {
      setComparing(false);
    }
  };

  const handleRestore = async (version: DocumentVersion) => {
    if (!confirm(`确定要恢复到版本 ${version.version} 吗？当前内容将被覆盖。`)) {
      return;
    }

    setRestoring(true);
    try {
      const res = await apiClient.post(`/documents/${documentId}/versions/${version.id}/restore`);
      if (res.data.success) {
        onRestore(version.id);
        onClose();
      }
    } catch (error) {
      console.error('恢复版本失败:', error);
    } finally {
      setRestoring(false);
    }
  };

  const getBlockTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      'paragraph': '段落',
      'heading1': '一级标题',
      'heading2': '二级标题',
      'heading3': '三级标题',
      'bulleted-list': '无序列表',
      'numbered-list': '有序列表',
      'checkbox': '待办清单',
      'quote': '引用',
      'code': '代码块',
      'table': '表格',
      'image': '图片',
      'divider': '分割线',
      'math': '数学公式',
      'diagram': '流程图',
      'embed': '嵌入',
      'video': '视频'
    };
    return labels[type] || type;
  };

  const renderDiff = () => {
    if (!diffResult) return null;

    const { diff, left, right } = diffResult;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
          <div>
            <div className="text-sm font-medium">版本 {left.version}</div>
            <div className="text-xs text-gray-500">{new Date(left.createdAt).toLocaleString('zh-CN')}</div>
          </div>
          <ChevronRight className="w-5 h-5 text-gray-400" />
          <div className="text-right">
            <div className="text-sm font-medium">版本 {right.version}</div>
            <div className="text-xs text-gray-500">{new Date(right.createdAt).toLocaleString('zh-CN')}</div>
          </div>
        </div>

        {diff.length === 0 ? (
          <div className="text-center py-8 text-gray-400">两个版本内容相同</div>
        ) : (
          <div className="space-y-2">
            {diff.map((change: any, index: number) => (
              <div
                key={index}
                className={`p-3 rounded-lg border ${
                  change.type === 'added'
                    ? 'bg-green-50 border-green-200'
                    : change.type === 'deleted'
                    ? 'bg-red-50 border-red-200'
                    : 'bg-yellow-50 border-yellow-200'
                }`}
              >
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`px-2 py-0.5 text-xs rounded ${
                      change.type === 'added'
                        ? 'bg-green-200 text-green-800'
                        : change.type === 'deleted'
                        ? 'bg-red-200 text-red-800'
                        : 'bg-yellow-200 text-yellow-800'
                    }`}
                  >
                    {change.type === 'added' ? '新增' : change.type === 'deleted' ? '删除' : '修改'}
                  </span>
                  <span className="text-xs text-gray-500">位置: {change.index}</span>
                </div>
                <div className="text-sm text-gray-700">
                  {change.type === 'modified' ? (
                    <div>
                      <div className="text-red-600 line-through mb-1">
                        {change.left?.type && getBlockTypeLabel(change.left.type)}
                      </div>
                      <div className="text-green-600">
                        → {change.right?.type && getBlockTypeLabel(change.right.type)}
                      </div>
                    </div>
                  ) : (
                    <div className={change.type === 'deleted' ? 'text-red-600' : 'text-green-600'}>
                      {getBlockTypeLabel(change.block?.type || change.right?.type)}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (showCompare) {
    return (
      <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl w-full max-w-4xl max-h-[85vh] flex flex-col">
          <div className="flex items-center justify-between p-4 border-b">
            <h3 className="font-semibold flex items-center gap-2">
              <GitCompare className="w-5 h-5" />
              版本对比
            </h3>
            <button
              onClick={() => {
                setShowCompare(false);
                setDiffResult(null);
              }}
              className="p-2 hover:bg-gray-100 rounded-full"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-6">
            {comparing ? (
              <div className="text-center py-12">
                <LoadingSpinner />
                <p className="mt-4 text-gray-500">正在对比版本...</p>
              </div>
            ) : (
              renderDiff()
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-4 border-b">
          <h3 className="font-semibold flex items-center gap-2">
            <Clock className="w-5 h-5" />
            版本历史
            <span className="text-sm font-normal text-gray-500">({versions.length} 个版本)</span>
          </h3>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="text-center py-12">
              <LoadingSpinner />
            </div>
          ) : versions.length === 0 ? (
            <div className="text-center py-12 text-gray-400">
              <Clock className="w-12 h-12 mx-auto mb-2 opacity-50" />
              <p>暂无版本记录</p>
              <p className="text-sm mt-1">编辑文档后会自动生成版本</p>
            </div>
          ) : (
            <div className="space-y-3">
              {versions.map((version, index) => (
                <div
                  key={version.id}
                  className={`p-4 rounded-lg border cursor-pointer transition-all ${
                    selectedVersion?.id === version.id
                      ? 'border-blue-500 bg-blue-50'
                      : 'border-gray-200 hover:border-blue-300'
                  }`}
                  onClick={() => setSelectedVersion(version)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-start gap-3">
                      <Avatar
                        user={{
                          id: version.creator?.id || '',
                          name: version.creator?.name || '',
                          avatar_url: (version.creator as any)?.avatarUrl || (version.creator as any)?.avatar
                        }}
                        size="sm"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-medium">版本 {version.version}</span>
                          {version.is_merged && (
                            <span className="px-1.5 py-0.5 bg-gray-100 text-gray-500 text-xs rounded">
                              自动合并
                            </span>
                          )}
                          {index === 0 && (
                            <span className="px-1.5 py-0.5 bg-green-100 text-green-700 text-xs rounded">
                              当前
                            </span>
                          )}
                        </div>
                        <div className="text-sm text-gray-500 mt-1">
                          {version.creator?.name} · {formatTime(version.created_at)}
                        </div>
                        {version.summary && (
                          <p className="text-sm text-gray-600 mt-2">{version.summary}</p>
                        )}
                        {version.operations_count && (
                          <div className="text-xs text-gray-400 mt-1">
                            {version.operations_count} 次操作
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (!compareVersions.left) {
                            setCompareVersions(prev => ({ ...prev, left: version.id }));
                          } else if (!compareVersions.right && compareVersions.left !== version.id) {
                            setCompareVersions(prev => ({ ...prev, right: version.id }));
                          } else {
                            setCompareVersions({ left: version.id, right: null });
                          }
                        }}
                        className={`p-1.5 rounded hover:bg-gray-100 ${
                          compareVersions.left === version.id || compareVersions.right === version.id
                            ? 'bg-blue-100 text-blue-600'
                            : 'text-gray-500'
                        }`}
                        title="选择对比版本"
                      >
                        <GitCompare className="w-4 h-4" />
                      </button>
                      {index > 0 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRestore(version);
                          }}
                          disabled={restoring}
                          className="p-1.5 rounded hover:bg-blue-100 text-blue-600"
                          title="恢复此版本"
                        >
                          <RotateCcw className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {(compareVersions.left || compareVersions.right) && (
          <div className="p-4 border-t bg-gray-50">
            <div className="flex items-center justify-between">
              <div className="text-sm">
                {compareVersions.left && compareVersions.right ? (
                  <span>已选择两个版本进行对比</span>
                ) : (
                  <span className="text-gray-500">
                    已选择 1/2 个版本，点击另一个版本进行对比
                  </span>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={() => setCompareVersions({ left: null, right: null })}
                >
                  清除选择
                </Button>
                <Button
                  onClick={handleCompare}
                  disabled={!compareVersions.left || !compareVersions.right || comparing}
                >
                  <GitCompare className="w-4 h-4 mr-1" />
                  对比
                </Button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
