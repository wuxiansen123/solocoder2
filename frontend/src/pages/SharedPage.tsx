import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Header } from '../components/layout/Header';
import api from '../utils/api';
import { Document } from '../types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import {
  Share2,
  FileText,
  Clock,
  Users,
  ChevronRight,
} from 'lucide-react';
import dayjs from 'dayjs';

function SharedPage() {
  const navigate = useNavigate();
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadSharedDocuments();
  }, []);

  const loadSharedDocuments = async () => {
    setLoading(true);
    try {
      const response = await api.get('/workspace/shared');
      setDocuments(response.data.data.documents || []);
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const handleDocClick = (docId: string, teamId: string) => {
    navigate(`/workspace/${teamId}/document/${docId}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
              <Share2 className="w-7 h-7" />
              与我共享
            </h1>
            <p className="text-gray-500 mt-1">其他人分享给您的文档</p>
          </div>

          {loading ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner />
            </div>
          ) : documents.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <Share2 className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p className="text-lg font-medium">暂无共享文档</p>
              <p className="text-sm mt-1">当有成员分享文档给您时，将显示在这里</p>
            </div>
          ) : (
            <div className="space-y-4">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  onClick={() => handleDocClick(doc.id, doc.team_id)}
                  className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-10 h-10 bg-primary-100 rounded-lg flex items-center justify-center">
                        <FileText className="w-5 h-5 text-primary-600" />
                      </div>
                      <div>
                        <h3 className="font-medium text-gray-900">{doc.title}</h3>
                        <p className="text-sm text-gray-500">
                          最后编辑于 {dayjs(doc.updated_at).format('YYYY-MM-DD HH:mm')}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default SharedPage;
