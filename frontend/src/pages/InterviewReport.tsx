import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, Cell } from 'recharts';
import { interviewAPI, notificationAPI } from '../services/api';
import { InterviewReport as InterviewReportType } from '../types';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const InterviewReport: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [report, setReport] = useState<InterviewReportType | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedQuestions, setExpandedQuestions] = useState<Set<number>>(new Set());
  const [comments, setComments] = useState<Record<number, { content: string; reply?: string }[]>>({});
  const [newComment, setNewComment] = useState<Record<number, string>>({});
  const [sampleAnswers, setSampleAnswers] = useState<Record<number, string>>({});
  const [reassessing, setReassessing] = useState(false);

  useEffect(() => {
    const fetchReport = async () => {
      if (!id) return;
      try {
        const response = await interviewAPI.getReport(parseInt(id));
        setReport(response.data.data);
      } catch (error) {
        console.error('Failed to fetch report:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchReport();
  }, [id]);

  const getInterviewTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      technical: '技术面试',
      behavioral: '行为面试',
      general: '通用面试',
    };
    return labels[type] || type;
  };

  const toggleQuestionExpand = (questionId: number) => {
    const newExpanded = new Set(expandedQuestions);
    if (newExpanded.has(questionId)) {
      newExpanded.delete(questionId);
    } else {
      newExpanded.add(questionId);
    }
    setExpandedQuestions(newExpanded);
  };

  const fetchSampleAnswer = async (questionNumber: number) => {
    if (!id || sampleAnswers[questionNumber]) return;
    try {
      const response = await interviewAPI.getSampleAnswer(parseInt(id), questionNumber);
      setSampleAnswers(prev => ({
        ...prev,
        [questionNumber]: response.data.data.sample_answer
      }));
    } catch (error) {
      console.error('Failed to fetch sample answer:', error);
    }
  };

  const handleReassess = async () => {
    if (!id) return;
    setReassessing(true);
    try {
      await interviewAPI.reassess(parseInt(id));
      const response = await interviewAPI.getReport(parseInt(id));
      setReport(response.data.data);
    } catch (error) {
      console.error('Failed to reassess interview:', error);
    } finally {
      setReassessing(false);
    }
  };

  const handleAddComment = async (questionIndex: number) => {
    if (!id || !newComment[questionIndex]?.trim()) return;
    try {
      await notificationAPI.addComment(parseInt(id), questionIndex, newComment[questionIndex]);
      setComments(prev => ({
        ...prev,
        [questionIndex]: [
          ...(prev[questionIndex] || []),
          { content: newComment[questionIndex] }
        ]
      }));
      setNewComment(prev => ({ ...prev, [questionIndex]: '' }));
    } catch (error) {
      console.error('Failed to add comment:', error);
    }
  };

  const exportPDF = () => {
    if (!report) return;

    const doc = new jsPDF();
    
    doc.setFontSize(24);
    doc.text('面试评估报告', 105, 30, { align: 'center' });
    
    doc.setFontSize(12);
    doc.text(`候选人: ${report.user.nickname}`, 20, 50);
    doc.text(`职位: ${report.interview.target_position}`, 20, 60);
    doc.text(`面试类型: ${getInterviewTypeLabel(report.interview.interview_type)}`, 20, 70);
    doc.text(`总体得分: ${report.overall_scores.total.toFixed(1)} / 10`, 20, 80);

    const tableData = report.questions.map((q, index) => [
      index + 1,
      q.question_content.substring(0, 50) + (q.question_content.length > 50 ? '...' : ''),
      q.scores?.completeness || 0,
      q.scores?.clarity || 0,
      q.scores?.depth || 0,
      q.scores?.fluency || 0,
    ]);

    autoTable(doc, {
      startY: 100,
      head: [['题号', '问题', '内容', '逻辑', '深度', '流畅']],
      body: tableData,
      theme: 'grid',
    });

    const finalY = (doc as any).lastAutoTable.finalY || 200;
    
    doc.setFontSize(14);
    doc.text('优点总结', 20, finalY + 20);
    doc.setFontSize(10);
    report.strengths.forEach((s, i) => {
      doc.text(`• ${s}`, 20, finalY + 35 + i * 10);
    });

    doc.save(`面试报告-${report.interview.target_position}.pdf`);
  };

  const handleShare = async () => {
    if (!id) return;
    try {
      const response = await notificationAPI.shareInterview(parseInt(id));
      const shareUrl = `${window.location.origin}/share/${response.data.data.token}`;
      navigator.clipboard.writeText(shareUrl);
      alert('分享链接已复制到剪贴板');
    } catch (error) {
      console.error('Failed to share interview:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  if (!report) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">报告不存在</div>
      </div>
    );
  }

  const radarData = [
    { subject: '内容完整', score: report.overall_scores.completeness, fullMark: 10 },
    { subject: '逻辑清晰', score: report.overall_scores.clarity, fullMark: 10 },
    { subject: '专业深度', score: report.overall_scores.depth, fullMark: 10 },
    { subject: '表达流畅', score: report.overall_scores.fluency, fullMark: 10 },
  ];

  if (report.voice_analysis) {
    radarData.push({
      subject: '自信心',
      score: report.voice_analysis.confidence_score,
      fullMark: 10
    });
  }

  const keywordData = report.keyword_hits ? Object.entries(report.keyword_hits).map(([keyword, count]) => ({
    keyword,
    count
  })) : [];

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold text-gray-900">面试评估报告</h1>
        <div className="flex gap-3">
          <button
            onClick={handleReassess}
            disabled={reassessing}
            className="px-4 py-2 bg-orange-600 text-white font-medium rounded-lg hover:bg-orange-700 disabled:opacity-50 transition-colors"
          >
            {reassessing ? '重新评估中...' : '重新评估'}
          </button>
          <button
            onClick={handleShare}
            className="px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 transition-colors"
          >
            分享报告
          </button>
          <button
            onClick={exportPDF}
            className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            导出 PDF
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">基本信息</h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
          <div>
            <p className="text-sm text-gray-500">候选人</p>
            <p className="font-medium text-gray-900">{report.user.nickname}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">目标职位</p>
            <p className="font-medium text-gray-900">{report.interview.target_position}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">面试类型</p>
            <p className="font-medium text-gray-900">{getInterviewTypeLabel(report.interview.interview_type)}</p>
          </div>
          <div>
            <p className="text-sm text-gray-500">题目数量</p>
            <p className="font-medium text-gray-900">{report.questions.length} 题</p>
          </div>
        </div>
        {report.interview.mode === 'pressure' && (
          <div className="mt-4">
            <span className="px-3 py-1 bg-red-100 text-red-700 rounded-full text-sm">
              压力面试模式
            </span>
          </div>
        )}
      </div>

      {report.voice_analysis && (
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">🎤 语音分析</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
            <div className="text-center p-4 bg-blue-50 rounded-lg">
              <p className="text-sm text-gray-500">语速</p>
              <p className="text-2xl font-bold text-blue-600">{report.voice_analysis.speed.toFixed(1)}</p>
              <p className="text-xs text-gray-500">词/分钟</p>
            </div>
            <div className="text-center p-4 bg-purple-50 rounded-lg">
              <p className="text-sm text-gray-500">停顿频率</p>
              <p className="text-2xl font-bold text-purple-600">{report.voice_analysis.pause_freq.toFixed(2)}</p>
              <p className="text-xs text-gray-500">次/秒</p>
            </div>
            <div className="text-center p-4 bg-green-50 rounded-lg">
              <p className="text-sm text-gray-500">音量稳定性</p>
              <p className="text-2xl font-bold text-green-600">{report.voice_analysis.volume_std.toFixed(2)}</p>
              <p className="text-xs text-gray-500">标准差</p>
            </div>
            <div className="text-center p-4 bg-orange-50 rounded-lg">
              <p className="text-sm text-gray-500">自信度评分</p>
              <p className="text-2xl font-bold text-orange-600">{report.voice_analysis.confidence_score.toFixed(1)}</p>
              <p className="text-xs text-gray-500">/ 10</p>
            </div>
          </div>
        </div>
      )}

      {keywordData.length > 0 && (
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">🔑 关键词命中分析</h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={keywordData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="keyword" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="count" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">能力雷达图</h2>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="subject" />
                <PolarRadiusAxis angle={30} domain={[0, 10]} />
                <Radar
                  name="得分"
                  dataKey="score"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.6}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">总体评分</h2>
          <div className="flex items-center justify-center h-64">
            <div className="text-center">
              <div className="text-7xl font-bold text-blue-600">
                {report.overall_scores.total.toFixed(1)}
              </div>
              <p className="text-gray-500 mt-2">/ 10</p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4 mt-4">
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <p className="text-2xl font-bold text-gray-900">{report.overall_scores.completeness.toFixed(1)}</p>
              <p className="text-sm text-gray-500">内容完整</p>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <p className="text-2xl font-bold text-gray-900">{report.overall_scores.clarity.toFixed(1)}</p>
              <p className="text-sm text-gray-500">逻辑清晰</p>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <p className="text-2xl font-bold text-gray-900">{report.overall_scores.depth.toFixed(1)}</p>
              <p className="text-sm text-gray-500">专业深度</p>
            </div>
            <div className="text-center p-3 bg-gray-50 rounded-lg">
              <p className="text-2xl font-bold text-gray-900">{report.overall_scores.fluency.toFixed(1)}</p>
              <p className="text-sm text-gray-500">表达流畅</p>
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">AI 评估摘要</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <h3 className="font-medium text-green-700 mb-2 flex items-center gap-2">
              <span>✓</span> 优点
            </h3>
            <ul className="space-y-2">
              {report.strengths.map((s, i) => (
                <li key={i} className="text-sm text-gray-600">• {s}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-orange-700 mb-2 flex items-center gap-2">
              <span>!</span> 改进建议
            </h3>
            <ul className="space-y-2">
              {report.improvements.map((s, i) => (
                <li key={i} className="text-sm text-gray-600">• {s}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="font-medium text-blue-700 mb-2 flex items-center gap-2">
              <span>📚</span> 推荐学习
            </h3>
            <ul className="space-y-2">
              {report.recommendations.map((s, i) => (
                <li key={i} className="text-sm text-gray-600">• {s}</li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
        <h2 className="text-xl font-semibold text-gray-900 mb-4">题目详情</h2>
        <div className="space-y-6">
          {report.questions.map((question, index) => (
            <div key={question.id} className="p-4 border border-gray-200 rounded-lg">
              <div
                className="flex items-start justify-between mb-3 cursor-pointer"
                onClick={() => toggleQuestionExpand(question.id)}
              >
                <div>
                  <span className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded-full mr-2">
                    第 {index + 1} 题
                  </span>
                  <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">
                    {question.question_type}
                  </span>
                </div>
                {question.scores && (
                  <div className="flex gap-3 text-sm">
                    <span className="text-gray-600">完整: <span className="font-medium text-blue-600">{question.scores.completeness.toFixed(1)}</span></span>
                    <span className="text-gray-600">逻辑: <span className="font-medium text-blue-600">{question.scores.clarity.toFixed(1)}</span></span>
                    <span className="text-gray-600">深度: <span className="font-medium text-blue-600">{question.scores.depth.toFixed(1)}</span></span>
                    <span className="text-gray-600">流畅: <span className="font-medium text-blue-600">{question.scores.fluency.toFixed(1)}</span></span>
                  </div>
                )}
              </div>
              <p className="text-gray-900 font-medium mb-3">{question.question_content}</p>
              <div className="bg-gray-50 rounded-lg p-3">
                <p className="text-sm text-gray-600 font-medium mb-1">你的回答：</p>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{question.user_answer}</p>
              </div>
              {question.ai_comment && (
                <div className="mt-3 bg-blue-50 rounded-lg p-3">
                  <p className="text-sm text-blue-700 font-medium mb-1">AI 评语：</p>
                  <p className="text-sm text-blue-600">{question.ai_comment}</p>
                </div>
              )}

              <div className="mt-4 flex gap-3">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    fetchSampleAnswer(index + 1);
                  }}
                  className="px-3 py-1 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition-colors"
                >
                  查看示例答案
                </button>
              </div>

              {sampleAnswers[index + 1] && (
                <div className="mt-3 bg-green-50 rounded-lg p-3">
                  <p className="text-sm text-green-700 font-medium mb-1">示例答案：</p>
                  <p className="text-sm text-green-600 whitespace-pre-wrap">{sampleAnswers[index + 1]}</p>
                </div>
              )}

              {expandedQuestions.has(question.id) && (
                <div className="mt-4 pt-4 border-t border-gray-200">
                  <h4 className="text-sm font-medium text-gray-700 mb-2">💬 评论</h4>
                  <div className="space-y-3 mb-4">
                    {comments[index]?.map((comment, i) => (
                      <div key={i} className="bg-yellow-50 rounded-lg p-3">
                        <p className="text-sm text-gray-700">{comment.content}</p>
                        {comment.reply && (
                          <div className="mt-2 pl-4 border-l-2 border-yellow-300">
                            <p className="text-sm text-gray-600">回复: {comment.reply}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newComment[index] || ''}
                      onChange={(e) => setNewComment(prev => ({ ...prev, [index]: e.target.value }))}
                      placeholder="添加评论..."
                      className="flex-1 px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-blue-500 focus:border-blue-500"
                      onClick={(e) => e.stopPropagation()}
                    />
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleAddComment(index);
                      }}
                      className="px-4 py-2 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      发送
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default InterviewReport;
