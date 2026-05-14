import React, { useState, useEffect } from 'react';
import { X, Search, FileText, Plus, Sparkles, Check } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { DocumentTemplate } from '../../types';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';

interface TemplateSelectorProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (template: DocumentTemplate) => void;
  teamId: string;
}

export function TemplateSelector({ isOpen, onClose, onSelect, teamId }: TemplateSelectorProps) {
  const [templates, setTemplates] = useState<DocumentTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    if (isOpen) {
      fetchTemplates();
    }
  }, [isOpen, teamId]);

  const fetchTemplates = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/templates?teamId=${teamId}`);
      if (res.data.success) {
        setTemplates(res.data.data.templates || []);
        setCategories(res.data.data.categories || []);
      }
    } catch (error) {
      console.error('获取模板失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTemplates = templates.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.description && t.description.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCategory = selectedCategory === 'all' || t.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const publicTemplates = filteredTemplates.filter(t => t.template_type === 'public');
  const teamTemplates = filteredTemplates.filter(t => t.template_type === 'team');

  if (!isOpen) return null;

  const renderTemplateCard = (template: DocumentTemplate) => (
    <div
      key={template.id}
      onClick={() => onSelect(template)}
      className="border rounded-lg p-4 hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group"
    >
      <div className="aspect-video bg-gradient-to-br from-gray-100 to-gray-50 rounded mb-3 flex items-center justify-center overflow-hidden">
        {template.thumbnail_url ? (
          <img
            src={template.thumbnail_url}
            alt={template.name}
            className="w-full h-full object-cover"
          />
        ) : (
          <FileText className="w-12 h-12 text-gray-300" />
        )}
        <div className="absolute inset-0 bg-blue-500/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
          <span className="bg-blue-500 text-white px-3 py-1 rounded-full text-sm flex items-center gap-1">
            <Plus className="w-4 h-4" /> 使用模板
          </span>
        </div>
      </div>
      <h4 className="font-medium text-sm truncate">{template.name}</h4>
      {template.description && (
        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{template.description}</p>
      )}
      {template.category && (
        <span className="inline-block mt-2 px-2 py-0.5 bg-gray-100 text-xs text-gray-600 rounded">
          {template.category}
        </span>
      )}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-4xl max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-6 border-b">
          <div>
            <h2 className="text-xl font-semibold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-yellow-500" />
              从模板创建文档
            </h2>
            <p className="text-sm text-gray-500 mt-1">选择一个模板快速开始</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-full"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b bg-gray-50">
          <div className="flex flex-wrap gap-4">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索模板..."
                className="w-full pl-10 pr-4 py-2 border rounded-lg"
              />
            </div>
            <div className="flex gap-2 flex-wrap">
              <button
                onClick={() => setSelectedCategory('all')}
                className={`px-3 py-2 rounded-lg text-sm ${
                  selectedCategory === 'all'
                    ? 'bg-blue-500 text-white'
                    : 'bg-white border hover:bg-gray-50'
                }`}
              >
                全部
              </button>
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-2 rounded-lg text-sm ${
                    selectedCategory === cat
                      ? 'bg-blue-500 text-white'
                      : 'bg-white border hover:bg-gray-50'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="text-center py-12 text-gray-400">加载中...</div>
          ) : (
            <div className="space-y-8">
              {publicTemplates.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-4 flex items-center gap-2">
                    <Sparkles className="w-4 h-4" />
                    内置模板
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {publicTemplates.map(renderTemplateCard)}
                  </div>
                </div>
              )}

              {teamTemplates.length > 0 && (
                <div>
                  <h3 className="text-sm font-medium text-gray-500 mb-4">团队模板</h3>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                    {teamTemplates.map(renderTemplateCard)}
                  </div>
                </div>
              )}

              {filteredTemplates.length === 0 && (
                <div className="text-center py-12 text-gray-400">
                  <FileText className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>没有找到匹配的模板</p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t flex justify-between">
          <Button
            variant="secondary"
            onClick={onClose}
          >
            取消
          </Button>
          <Button
            onClick={() => onSelect({} as DocumentTemplate)}
            variant="secondary"
          >
            <Plus className="w-4 h-4 mr-1" />
            空白文档
          </Button>
        </div>
      </div>
    </div>
  );
}
