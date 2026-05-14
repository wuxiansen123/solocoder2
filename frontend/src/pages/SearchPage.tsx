import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDebounce } from 'use-debounce';
import { Header } from '../components/layout/Header';
import api from '../utils/api';
import { SearchResult, SearchScope } from '../types';
import { LoadingSpinner } from '../components/ui/LoadingSpinner';
import {
  Search,
  FileText,
  Clock,
  Users,
  Filter,
  ChevronRight,
} from 'lucide-react';
import dayjs from 'dayjs';

function SearchPage() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [scope, setScope] = useState<SearchScope>('all');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);

  const [debouncedQuery] = useDebounce(query, 300);

  const scopes: { value: SearchScope; label: string }[] = [
    { value: 'all', label: '全部文档' },
    { value: 'created', label: '我创建的' },
    { value: 'shared', label: '与我共享' },
    { value: 'team', label: '团队文档' },
  ];

  useEffect(() => {
    if (debouncedQuery.length < 2) {
      setResults([]);
      return;
    }

    performSearch(1);
  }, [debouncedQuery, scope]);

  const performSearch = async (pageNum: number) => {
    setLoading(true);
    try {
      const response = await api.get('/workspace/search', {
        params: {
          query: debouncedQuery,
          scope,
          page: pageNum,
          limit: 20,
        },
      });

      const newResults = response.data.data.results || [];
      if (pageNum === 1) {
        setResults(newResults);
      } else {
        setResults((prev) => [...prev, ...newResults]);
      }
      setHasMore(newResults.length === 20);
    } catch (error) {
    } finally {
      setLoading(false);
    }
  };

  const loadMore = () => {
    const nextPage = page + 1;
    setPage(nextPage);
    performSearch(nextPage);
  };

  const handleResultClick = (result: SearchResult) => {
    navigate(`/workspace/default/document/${result.document_id}`);
  };

  const renderHighlight = (text: string) => {
    if (!text) return null;
    return (
      <span
        dangerouslySetInnerHTML={{
          __html: text.replace(/<mark>/g, '<span class="search-highlight">').replace(/<\/mark>/g, '</span>'),
        }}
      />
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 p-8">
        <div className="max-w-4xl mx-auto">
          <div className="mb-8">
            <h1 className="text-2xl font-bold text-gray-900 mb-6">搜索文档</h1>

            <div className="flex gap-4">
              <div className="flex-1 relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="输入关键词搜索文档..."
                  className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as SearchScope)}
                className="px-4 py-3 border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500"
              >
                {scopes.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading && results.length === 0 ? (
            <div className="flex justify-center py-12">
              <LoadingSpinner />
            </div>
          ) : query.length < 2 ? (
            <div className="text-center py-12 text-gray-500">
              <Search className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p>输入至少2个字符开始搜索</p>
            </div>
          ) : results.length === 0 ? (
            <div className="text-center py-12 text-gray-500">
              <FileText className="w-16 h-16 mx-auto mb-4 text-gray-300" />
              <p>没有找到匹配的文档</p>
            </div>
          ) : (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                找到 {results.length} 个结果
              </p>

              {results.map((result) => (
                <div
                  key={result.document_id}
                  onClick={() => handleResultClick(result)}
                  className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="text-lg font-medium text-gray-900 mb-2">
                        {result.title_highlight
                          ? renderHighlight(result.title_highlight)
                          : result.title}
                      </h3>
                      {result.content_highlight && (
                        <p className="text-gray-600 text-sm line-clamp-2">
                          {renderHighlight(result.content_highlight)}
                        </p>
                      )}
                      <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" />
                          {dayjs(result.updated_at).format('YYYY-MM-DD HH:mm')}
                        </span>
                        <span className="flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          {result.author_name}
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-5 h-5 text-gray-400" />
                  </div>
                </div>
              ))}

              {hasMore && (
                <div className="text-center py-6">
                  <button
                    onClick={loadMore}
                    className="px-6 py-2 text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                    disabled={loading}
                  >
                    {loading ? '加载中...' : '加载更多'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

export default SearchPage;
