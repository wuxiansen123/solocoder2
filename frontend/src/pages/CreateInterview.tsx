import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { interviewAPI, resumeAPI, questionBankAPI } from '../services/api';
import { ResumeParseResult } from '../types';

const CreateInterview: React.FC = () => {
  const [interviewType, setInterviewType] = useState('technical');
  const [interviewMode, setInterviewMode] = useState('normal');
  const [targetPosition, setTargetPosition] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [resumeData, setResumeData] = useState<ResumeParseResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [useQuestionBank, setUseQuestionBank] = useState(false);
  const navigate = useNavigate();

  const interviewTypes = [
    { value: 'technical', label: '技术面试', description: '考察技术能力、项目经验、问题解决能力' },
    { value: 'behavioral', label: '行为面试', description: '考察软技能、团队协作、压力应对能力' },
    { value: 'general', label: '通用面试', description: '综合考察各方面能力' },
  ];

  const interviewModes = [
    { value: 'normal', label: '普通模式', description: '标准面试流程，按顺序回答问题' },
    { value: 'pressure', label: '压力面试', description: 'AI面试官持续追问，测试抗压能力' },
    { value: 'timeboxed', label: '限时模式', description: '每道题有回答时间限制，超时自动跳转' },
  ];

  const handleResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.pdf')) {
      alert('只支持PDF格式文件');
      return;
    }

    setUploading(true);
    try {
      const response = await resumeAPI.upload(file);
      setResumeData(response.data.data);
    } catch (error) {
      console.error('Failed to upload resume:', error);
      alert('简历解析失败，请重试');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const response = await interviewAPI.create({
        interview_type: interviewType,
        target_position: targetPosition,
        job_description: jobDescription,
        mode: interviewMode,
      });

      const interviewId = response.data.data.id;
      
      if (useQuestionBank) {
        await questionBankAPI.getRecommendations(targetPosition, 10);
      } else {
        await interviewAPI.generateQuestions(interviewId);
      }

      navigate(`/interviews/${interviewId}`);
    } catch (error) {
      console.error('Failed to create interview:', error);
      alert('创建面试失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto">
      <h1 className="text-3xl font-bold text-gray-900 mb-8">创建新面试</h1>

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">选择面试类型</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {interviewTypes.map((type) => (
              <label
                key={type.value}
                className={`p-4 border-2 rounded-xl cursor-pointer transition-all ${interviewType === type.value ? 'border-blue-500 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <input
                  type="radio"
                  name="interviewType"
                  value={type.value}
                  checked={interviewType === type.value}
                  onChange={(e) => setInterviewType(e.target.value)}
                  className="sr-only"
                />
                <h3 className="font-semibold text-gray-900">{type.label}</h3>
                <p className="text-sm text-gray-500 mt-1">{type.description}</p>
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">选择面试模式</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {interviewModes.map((mode) => (
              <label
                key={mode.value}
                className={`p-4 border-2 rounded-xl cursor-pointer transition-all ${interviewMode === mode.value ? 'border-purple-500 bg-purple-50' : 'border-gray-200 hover:border-gray-300'}`}
              >
                <input
                  type="radio"
                  name="interviewMode"
                  value={mode.value}
                  checked={interviewMode === mode.value}
                  onChange={(e) => setInterviewMode(e.target.value)}
                  className="sr-only"
                />
                <h3 className="font-semibold text-gray-900">{mode.label}</h3>
                <p className="text-sm text-gray-500 mt-1">{mode.description}</p>
              </label>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">职位信息</h2>
          <div className="space-y-4">
            <div>
              <label htmlFor="targetPosition" className="block text-sm font-medium text-gray-700 mb-1">
                目标职位名称
              </label>
              <input
                id="targetPosition"
                type="text"
                required
                value={targetPosition}
                onChange={(e) => setTargetPosition(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                placeholder="例如：高级前端工程师"
              />
            </div>
            <div>
              <label htmlFor="jobDescription" className="block text-sm font-medium text-gray-700 mb-1">
                职位描述
              </label>
              <textarea
                id="jobDescription"
                required
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                rows={6}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                placeholder="请粘贴职位描述，包括任职要求、岗位职责等信息..."
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">上传简历（可选）</h2>
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center">
            {uploading ? (
              <div className="text-gray-500">解析中...</div>
            ) : resumeData ? (
              <div className="text-left">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-green-600 font-medium">✓ 简历解析成功</span>
                  <button
                    type="button"
                    onClick={() => setResumeData(null)}
                    className="text-sm text-gray-500 hover:text-gray-700"
                  >
                    重新上传
                  </button>
                </div>
                {resumeData.skills.length > 0 && (
                  <div className="mb-3">
                    <span className="text-sm font-medium text-gray-700">提取的技能：</span>
                    <div className="flex flex-wrap gap-2 mt-2">
                      {resumeData.skills.map((skill, index) => (
                        <span key={index} className="px-2 py-1 bg-blue-100 text-blue-700 text-xs rounded-full">
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {resumeData.companies.length > 0 && (
                  <div className="mb-3">
                    <span className="text-sm font-medium text-gray-700">工作经历：</span>
                    <span className="text-sm text-gray-600 ml-2">{resumeData.companies.join(', ')}</span>
                  </div>
                )}
              </div>
            ) : (
              <label className="cursor-pointer">
                <div className="text-gray-500 mb-2">📄</div>
                <p className="text-sm text-gray-600">点击或拖拽上传PDF简历</p>
                <input
                  type="file"
                  accept=".pdf"
                  onChange={handleResumeUpload}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={loading}
            className="px-8 py-3 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? '生成题目中...' : '开始创建面试'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default CreateInterview;
