import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import api from '../utils/api';
import { Document } from '../types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import {
  Trash2,
  RotateCcw,
  Trash,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import dayjs from 'dayjs';
import toast from 'react-hot-toast';

function TrashPage() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const loadTrash = async () => {
    setLoading(true);
    try {
      const response = await api.get('/workspace/default/trash');
      setDocuments(response.data.data.documents || []);
    } catch (error) {
      toast.error('加载回收站失败');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTrash();
  }, []);

  const handleRestore = async (docId: string) => {
    try {
      await api.post(`/workspace/default/documents/${docId}/restore`);
      toast.success('文档已恢复');
      loadTrash();
    } catch (error) {
      toast.error('恢复失败');
    }
  };

  const handleDeletePermanent = async (docId: string) => {
    if (!confirm('确定要永久删除这个文档吗？此操作无法撤销。')) {
      return;
    }

    try {
      await api.delete(`/workspace/default/documents/${docId}/permanent`);
      toast.success('文档已永久删除');
      setSelectedId(null);
      loadTrash();
    } catch (error) {
      toast.error('删除失败');
    }
  };

  const handleEmptyTrash = async () => {
    if (!confirm('确定要清空回收站吗？所有文档将被永久删除。')) {
      return;
    }

    try {
      for (const doc of documents) {
        await api.delete(`/workspace/default/documents/${doc.id}/permanent`);
      }
      toast.success('回收站已清空');
      loadTrash();
    } catch (error) {
      toast.error('清空失败');
    }
  };

  const getDaysUntilExpiry = (deletedAt: string) => {
    const expiry = dayjs(deletedAt).add(30, 'day');
    return expiry.diff(dayjs(), 'day');
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                <Trash2 className="w-7 h-7" />
                回收站
              </h1>
              <p className="text-gray-500 mt-1">删除的文档将在此保留30天，之后会被永久删除</p>
            </div>
            {documents.length > 0 && (
              <button
                onClick={handleEmptyTrash}
                className="px-4 py-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-2"
              >
                <Trash className="w-4 h-4" />
                清空回收站
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner />
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Trash2 className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium">回收站为空</p>
              <p className="text-sm mt-1">删除的文档将显示在这里</p>
            </div>
          ) : (
            <div className="space-y-2">
              {documents.map((doc) => {
                const daysUntilExpiry = getDaysUntilExpiry(doc.deleted_at || doc.updated_at);
                return (
                  <div
                    key={doc.id}
                    className="bg-white rounded-xl p-4 border border-gray-200 hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                          <FileText className="w-5 h-5 text-gray-500" />
                        </div>
                        <div>
                          <h3 className="font-medium text-gray-900">{doc.title}</h3>
                          <p className="text-sm text-gray-500">
                            删除于 {dayjs(doc.deleted_at || doc.updated_at).format('YYYY-MM-DD HH:mm')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        {daysUntilExpiry <= 7 && (
                          <span className="flex items-center gap-1 text-xs text-orange-600">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            {daysUntilExpiry} 天后永久删除
                          </span>
                        )}

                        <div className="flex gap-2">
                          <button
                            onClick={() => handleRestore(doc.id)}
                            className="px-3 py-1.5 text-sm text-primary-600 hover:bg-primary-50 rounded-lg transition-colors flex items-center gap-1"
                          >
                            <RotateCcw className="w-4 h-4" />
                            恢复
                          </button>
                          <button
                            onClick={() => handleDeletePermanent(doc.id)}
                            className="px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors flex items-center gap-1"
                          >
                            <Trash className="w-4 h-4" />
                            永久删除
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default TrashPage;
