import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { interviewAPI } from '../services/api';
import { Interview, InterviewQuestion } from '../types';

const InterviewDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [interview, setInterview] = useState<Interview | null>(null);
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchData = async () => {
      if (!id) return;
      try {
        const [interviewRes, questionsRes] = await Promise.all([
          interviewAPI.get(parseInt(id)),
          interviewAPI.getQuestions(parseInt(id)),
        ]);
        setInterview(interviewRes.data.data);
        setQuestions(questionsRes.data.data);
      } catch (error) {
        console.error('Failed to fetch interview:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [id]);

  const getInterviewTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      technical: '技术面试',
      behavioral: '行为面试',
      general: '通用面试',
    };
    return labels[type] || type;
  };

  const startInterview = async () => {
    if (!id) return;
    try {
      await interviewAPI.start(parseInt(id));
      navigate(`/interviews/${id}/chat`);
    } catch (error) {
      console.error('Failed to start interview:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (!interview) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">面试不存在</div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
        <h1 className="text-2xl font-bold text-gray-900 mb-4">{interview.target_position}</h1>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div>
            <p className="text-sm text-gray-500">面试类型</p>
            <p className="font-medium text-gray-900">{getInterviewTypeLabel(interview.interview_type)}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">题目数量</p>
            <p className="font-medium text-gray-900">{interview.total_questions} 题</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">已完成</p>
            <p className="font-medium text-gray-900">{interview.completed_questions} 题</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">状态</p>
            <p className="font-medium text-blue-600">
              {interview.status === 'pending' ? '待开始' : interview.status === 'ongoing' ? '进行中' : '已完成'}
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">面试题目</h2>
        <div className="space-y-4">
          {questions.map((question, index) => (
            <div
              key={question.id}
              className="p-4 border border-gray-200 rounded-lg hover:border-blue-300 transition-colors"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full">
                      第 {index + 1} 题
                    </span>
                    <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">
                      {question.question_type}
                    </span>
                    {question.status === 'answered' && (
                      <span className="px-2 py-1 bg-green-100 text-green-700 text-xs rounded-full">
                        已回答
                      </span>
                    )}
                  </div>
                  <p className="text-gray-900">{question.question_content}</p>
                  {question.user_answer && (
                    <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                      <p className="text-sm text-gray-600 font-medium mb-1">你的回答：</p>
                      <p className="text-sm text-gray-700">{question.user_answer}</p>
                    </div>
                  )}
                  {question.scores && (
                    <div className="mt-3 flex gap-4 text-sm">
                      <span className="text-gray-600">内容完整: <span className="font-medium text-blue-600">{question.scores.completeness}</span></span>
                      <span className="text-gray-600">逻辑清晰: <span className="font-medium text-blue-600">{question.scores.clarity}</span></span>
                      <span className="text-gray-600">专业深度: <span className="font-medium text-blue-600">{question.scores.depth}</span></span>
                      <span className="text-gray-600">表达流畅: <span className="font-medium text-blue-600">{question.scores.fluency}</span></span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex justify-center">
        {interview.status === 'pending' && (
          <button
            onClick={startInterview}
            className="px-8 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            开始面试
          </button>
        )}
        {interview.status === 'ongoing' && (
          <button
            onClick={() => navigate(`/interviews/${id}/chat`)}
            className="px-8 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            继续面试
          </button>
        )}
        {interview.status === 'completed' && (
          <button
            onClick={() => navigate(`/interviews/${id}/report`)}
            className="px-8 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            查看报告
          </button>
        )}
      </div>
    </div>
  );
};

export default InterviewDetail;
