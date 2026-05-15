import React, { useState, useEffect } from 'react';
import { questionBankAPI } from '../services/api';

const QuestionBank: React.FC = () => {
  const [questions, setQuestions] = useState<any[]>([]);
  const [hotQuestions, setHotQuestions] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [filters, setFilters] = useState({
    question_type: '',
    difficulty_level: '',
    position_category: '',
    search: '',
  });
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);

  useEffect(() => {
    loadQuestions();
    loadHotQuestions();
  }, [page, filters]);

  const loadQuestions = async () => {
    setLoading(true);
    try {
      const response = await questionBankAPI.list(page, 20, filters);
      setQuestions(response.data.data.questions);
      setTotal(response.data.data.total);
    } catch (error) {
      console.error('Failed to load questions:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadHotQuestions = async () => {
    try {
      const response = await questionBankAPI.getHot(10);
      setHotQuestions(response.data.data);
    } catch (error) {
      console.error('Failed to load hot questions:', error);
    }
  };

  const toggleFavorite = async (id: number) => {
    try {
      await questionBankAPI.toggleFavorite(id);
      loadQuestions();
      loadHotQuestions();
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    }
  };

  const likeQuestion = async (id: number) => {
    try {
      await questionBankAPI.like(id);
      loadQuestions();
      loadHotQuestions();
    } catch (error) {
      console.error('Failed to like question:', error);
    }
  };

  const getTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      technical: '技术',
      behavioral: '行为',
      coding: '编程',
      design: '系统设计',
      choice: '选择题',
    };
    return labels[type] || type;
  };

  const getDifficultyColor = (level: string) => {
    const colors: Record<string, string> = {
      easy: 'bg-green-100 text-green-700',
      medium: 'bg-yellow-100 text-yellow-700',
      hard: 'bg-orange-100 text-orange-700',
      expert: 'bg-red-100 text-red-700',
    };
    return colors[level] || 'bg-gray-100 text-gray-700';
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <div className="p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900">面试题库</h1>
        <button
          onClick={() => setShowFilters(!showFilters)}
          className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
        >
          🔍 筛选
        </button>
      </div>

      {showFilters && (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 mb-6">
        <div className="grid grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">题目类型</label>
            <select
              value={filters.question_type}
              onChange={(e) => setFilters({ ...filters, question_type: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">全部类型</option>
              <option value="technical">技术</option>
              <option value="behavioral">行为</option>
              <option value="coding">编程</option>
              <option value="design">系统设计</option>
              <option value="choice">选择题</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">难度级别</label>
            <select
              value={filters.difficulty_level}
              onChange={(e) => setFilters({ ...filters, difficulty_level: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">全部难度</option>
              <option value="easy">初级</option>
              <option value="medium">中级</option>
              <option value="hard">高级</option>
              <option value="expert">专家</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">职位类别</label>
            <select
              value={filters.position_category}
              onChange={(e) => setFilters({ ...filters, position_category: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="">全部职位</option>
              <option value="frontend">前端开发</option>
              <option value="backend">后端开发</option>
              <option value="data">数据科学</option>
              <option value="ai">AI/ML</option>
              <option value="product">产品</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">搜索</label>
            <input
              type="text"
              value={filters.search}
              onChange={(e) => setFilters({ ...filters, search: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
              placeholder="搜索题目关键词..."
            />
          </div>
        </div>
      </div>
    )}

    <div className="grid grid-cols-12 gap-6">
      <div className="col-span-9">
        {loading ? (
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
            <div className="text-gray-500">加载中...</div>
          </div>
        ) : (
          <div className="space-y-4">
            {questions.map((question) => (
              <div
                key={question.id}
                className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 hover:border-blue-200 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded-full text-xs font-medium">
                        {getTypeLabel(question.question_type)}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getDifficultyColor(question.difficulty_level)}`}>
                        {question.difficulty_level}
                      </span>
                      {question.position_category && (
                        <span className="px-2 py-1 bg-purple-100 text-purple-700 rounded-full text-xs font-medium">
                          {question.position_category}
                        </span>
                      )}
                      {question.tags?.map((tag: string, i: number) => (
                        <span key={i} className="px-2 py-1 bg-gray-100 text-gray-600 rounded-full text-xs">
                          {tag}
                        </span>
                      ))}
                    </div>
                    <p className="text-gray-900 font-medium">{question.question_content}</p>
                    <div className="flex items-center gap-4 mt-3 text-sm text-gray-500">
                      <span>使用 {question.use_count || 0} 次</span>
                      <span>
                        <button
                          onClick={() => likeQuestion(question.id)}
                          className="flex items-center gap-1 hover:text-red-500 transition-colors"
                        >
                          👍 {question.like_count || 0}
                        </button>
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => toggleFavorite(question.id)}
                    className={`text-2xl ${question.is_favorite ? 'text-yellow-500' : 'text-gray-300 hover:text-yellow-400'}`}
                  >
                    ★
                  </button>
                </div>
              </div>
            ))}

            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-6">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1)}
                  disabled={page === 1}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  上一页
                </button>
                <span className="text-gray-600">
                  第 {page} / {totalPages} 页
                </span>
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  下一页
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="col-span-3">
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6 sticky top-6">
          <h2 className="font-semibold text-gray-900 mb-4">🔥 热门题目</h2>
          <div className="space-y-3">
            {hotQuestions.slice(0, 10).map((question, index) => (
              <div key={question.id} className="flex items-start gap-3">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium text-white ${index < 3 ? 'bg-gradient-to-br from-orange-400 to-red-500' : 'bg-gray-200 text-gray-600'}`}>
                  {index + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-gray-900 truncate">{question.question_content}</p>
                  <p className="text-xs text-gray-500">{question.use_count || 0} 次使用</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-gradient-to-br from-blue-500 to-blue-600 rounded-xl p-6 mt-6 text-white">
          <h3 className="font-semibold mb-2">💡 智能推荐</h3>
          <p className="text-sm text-blue-100 mb-4">
            根据您的目标岗位和历史面试记录，为您推荐最合适的面试题组合。
          </p>
          <button
            onClick={async () => {
              try {
                const response = await questionBankAPI.getRecommendations('backend', 12);
                setQuestions(response.data.data);
              } catch (error) {
                  console.error('Failed to get recommendations:', error);
                }
            }}
            className="w-full py-2 bg-white text-blue-600 rounded-lg font-medium hover:bg-blue-50 transition-colors"
          >
            获取推荐题目
          </button>
        </div>
      </div>
    </div>
  </div>
  );
};

export default QuestionBank;
