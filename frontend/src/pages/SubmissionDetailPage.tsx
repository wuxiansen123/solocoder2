import React, { useEffect, useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { submissionApi, fieldApi } from '../services/api';
import type { Submission, FormField } from '../types';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';

interface SubmissionDetailPageProps {}

const SubmissionDetailPage: React.FC<SubmissionDetailPageProps> = () => {
  const { submissionId } = useParams<{ submissionId: string }>();
  const navigate = useNavigate();
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [fields, setFields] = useState<FormField[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (submissionId) {
      loadSubmission();
    }
  }, [submissionId]);

  const loadSubmission = async () => {
    if (!submissionId) return;

    setIsLoading(true);
    try {
      const response = await submissionApi.getSubmission(submissionId);
      if (response.data.success && response.data.data?.submission) {
        const submission = response.data.data.submission;
        setSubmission(submission);

        const fieldsResponse = await fieldApi.getFormFields(
          submission.formId,
          submission.versionNumber
        );
        if (fieldsResponse.data.success && fieldsResponse.data.data?.fields) {
          setFields(fieldsResponse.data.data.fields);
        }
      }
    } catch (error) {
      console.error('Failed to load submission:', error);
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  const getFieldLabel = (fieldId: string) => {
    const field = fields.find((f) => f.id === fieldId);
    return field?.config?.label || fieldId;
  };

  const renderValue = (fieldId: string, value: any) => {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return String(value);

    if (value === null || value === undefined) {
      return <span className="text-gray-400">-</span>;
    }

    if (field.type === 'checkbox' && Array.isArray(value)) {
      return (
        <div className="flex flex-wrap gap-2">
          {value.map((v: string, i: number) => (
            <span
              key={i}
              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800"
            >
              {v}
            </span>
          ))}
        </div>
      );
    }

    if (field.type === 'file' && typeof value === 'object' && value.fileUrl) {
      return (
        <div className="flex items-center space-x-2">
          <span className="text-gray-900">{value.fileName}</span>
          <a
            href={value.fileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center px-2.5 py-1 border border-transparent text-xs font-medium rounded text-blue-700 bg-blue-100 hover:bg-blue-200"
          >
            下载
          </a>
          {(value.fileSize && value.fileSize > 0) && (
            <span className="text-xs text-gray-500">
              ({(value.fileSize / 1024).toFixed(1)} KB)
            </span>
          )}
        </div>
      );
    }

    if (field.type === 'date') {
      return dayjs(value).format('YYYY-MM-DD');
    }

    return <span className="text-gray-900">{String(value)}</span>;
  };

  const handleDelete = async () => {
    if (!submissionId) return;
    if (!confirm('确定删除这条提交记录吗？')) return;

    try {
      const response = await submissionApi.deleteSubmission(submissionId);
      if (response.data.success) {
        toast.success('删除成功');
        navigate(-1);
      }
    } catch (error) {
      console.error('Delete failed:', error);
      toast.error('删除失败');
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">加载中...</p>
        </div>
      </div>
    );
  }

  if (!submission) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="text-4xl mb-4">📝</div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">提交记录不存在</h2>
          <button
            onClick={() => navigate(-1)}
            className="mt-4 text-blue-600 hover:text-blue-800"
          >
            返回
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate(-1)}
                className="text-gray-500 hover:text-gray-700"
              >
                ← 返回
              </button>
              <h1 className="text-xl font-bold text-gray-900">提交详情</h1>
            </div>
            <button
              onClick={handleDelete}
              className="inline-flex items-center px-3 py-1.5 border border-transparent text-sm font-medium rounded-md text-red-700 bg-red-100 hover:bg-red-200"
            >
              删除
            </button>
          </div>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 sm:px-0">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">提交信息</h3>
            </div>
            <div className="px-6 py-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <dt className="text-sm font-medium text-gray-500">提交ID</dt>
                <dd className="mt-1 text-sm text-gray-900 font-mono">
                  {submission.id}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">提交时间</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  {dayjs(submission.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                </dd>
              </div>
              <div>
                <dt className="text-sm font-medium text-gray-500">版本号</dt>
                <dd className="mt-1 text-sm text-gray-900">
                  v{submission.versionNumber}
                </dd>
              </div>
              {submission.submitterIp && (
                <div>
                  <dt className="text-sm font-medium text-gray-500">提交IP</dt>
                  <dd className="mt-1 text-sm text-gray-900 font-mono">
                    {submission.submitterIp}
                  </dd>
                </div>
              )}
              {submission.submitter?.name && (
                <div className="sm:col-span-2">
                  <dt className="text-sm font-medium text-gray-500">提交人</dt>
                  <dd className="mt-1 text-sm text-gray-900">
                    {submission.submitter.name} ({submission.submitter.email})
                  </dd>
                </div>
              )}
            </div>

            <div className="px-6 py-4 bg-gray-50 border-y border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">表单数据</h3>
            </div>
            <div className="divide-y divide-gray-200">
              {fields.map((field) => (
                <div key={field.id} className="px-6 py-4">
                  <dt className="text-sm font-medium text-gray-700">
                    {field.config.label}
                    {field.config.required && (
                      <span className="ml-1 text-red-500">*</span>
                    )}
                  </dt>
                  <dd className="mt-2">
                    {renderValue(field.id, submission.data[field.id])}
                  </dd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};

export default SubmissionDetailPage;
