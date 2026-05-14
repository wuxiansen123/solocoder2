import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import api from '../utils/api';
import { Document } from '../types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import { Input } from '../components/ui/Input';
import { Button } from '../components/ui/Button';
import { FileText, Lock, Clock } from 'lucide-react';
import dayjs from 'dayjs';

function PublicDocPage() {
  const { token } = useParams<{ token: string }>();
  const [loading, setLoading] = useState(true);
  const [document, setDocument] = useState<Document | null>(null);
  const [requirePassword, setRequirePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [accessing, setAccessing] = useState(false);

  useEffect(() => {
    checkAccess();
  }, [token]);

  const checkAccess = async () => {
    setLoading(true);
    try {
      const response = await api.post(`/permissions/share/${token}/access`);
      if (response.data.data.requires_password) {
        setRequirePassword(true);
      } else {
        setDocument(response.data.data.document);
      }
    } catch (error: any) {
    } finally {
      setLoading(false);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccessing(true);
    try {
      const response = await api.post(`/permissions/share/${token}/access`, {
        password,
      });
      setDocument(response.data.data.document);
      setRequirePassword(false);
    } catch (error: any) {
    } finally {
      setAccessing(false);
    }
  };

  const renderBlock = (block: any, index: number) => {
    switch (block.type) {
      case 'heading1':
        return <h1 key={index} className="text-3xl font-bold my-4">{block.content}</h1>;
      case 'heading2':
        return <h2 key={index} className="text-2xl font-semibold my-3">{block.content}</h2>;
      case 'heading3':
        return <h3 key={index} className="text-xl font-medium my-2">{block.content}</h3>;
      case 'codeBlock':
        return (
          <pre key={index} className="bg-gray-800 text-gray-100 p-4 rounded-lg my-4 overflow-x-auto">
            <code>{block.content}</code>
          </pre>
        );
      case 'blockquote':
        return (
          <blockquote key={index} className="border-l-4 border-primary-500 pl-4 my-4 text-gray-600 italic">
            {block.content}
          </blockquote>
        );
      case 'bulletList':
        return <li key={index} className="ml-6 list-disc">{block.content}</li>;
      case 'numberedList':
        return <li key={index} className="ml-6 list-decimal">{block.content}</li>;
      case 'todoList':
        return (
          <div key={index} className="flex items-center gap-2 my-1">
            <input type="checkbox" checked={block.properties?.checked} readOnly />
            <span className={block.properties?.checked ? 'line-through text-gray-400' : ''}>
              {block.content}
            </span>
          </div>
        );
      case 'divider':
        return <hr key={index} className="my-6 border-gray-200" />;
      case 'image':
        return (
          <div key={index} className="my-4">
            <img src={block.properties?.src} alt={block.properties?.alt || ''} className="max-w-full rounded-lg" />
          </div>
        );
      default:
        return <p key={index} className="my-2 leading-relaxed">{block.content}</p>;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  if (requirePassword) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8">
          <div className="text-center mb-6">
            <div className="w-16 h-16 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <Lock className="w-8 h-8 text-primary-600" />
            </div>
            <h1 className="text-xl font-semibold text-gray-900">此文档受密码保护</h1>
            <p className="text-gray-500 mt-2">请输入访问密码</p>
          </div>

          <form onSubmit={handleSubmitPassword} className="space-y-4">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="请输入密码"
              autoFocus
            />
            <Button type="submit" fullWidth loading={accessing}>
              访问文档
            </Button>
          </form>
        </div>
      </div>
    );
  }

  if (!document) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
        <div className="text-center">
          <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
          <h1 className="text-xl font-semibold text-gray-900">文档不存在或已过期</h1>
          <p className="text-gray-500 mt-2">请检查链接是否正确</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <FileText className="w-6 h-6 text-primary-600" />
          <span className="font-semibold text-gray-900">DocHub</span>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Clock className="w-4 h-4" />
          更新于 {dayjs(document.updated_at).format('YYYY-MM-DD HH:mm')}
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-8 py-12">
        <h1 className="text-4xl font-bold text-gray-900 mb-8">{document.title}</h1>

        <div className="prose prose-lg max-w-none">
          {document.blocks.map((block, index) => renderBlock(block, index))}
        </div>
      </main>
    </div>
  );
}

export default PublicDocPage;
