import React, { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { submissionApi, exportApi, fieldApi } from '../services/api';
import type { Submission, FormField } from '../types';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';

interface DataManagementPageProps {}

const DataManagementPage: React.FC<DataManagementPageProps> = () => {
  const { formId } = useParams<{ formId: string }>();
  const navigate = useNavigate();
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [fields, setFields] = useState<FormField[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [limit] = useState(20);
  const [total, setTotal] = useState(0);
  const [searchField, setSearchField] = useState('');
  const [searchValue, setSearchValue] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [selectedSubmissions, setSelectedSubmissions] = useState<string[]>([]);
  const [isExporting, setIsExporting] = useState(false);

  useEffect(() => {
    if (formId) {
      loadFields();
      loadSubmissions();
    }
  }, [formId, page, searchField, searchValue, startDate, endDate]);

  const loadFields = async () => {
    if (!formId) return;
    try {
      const response = await fieldApi.getFormFields(formId);
      if (response.data.success && response.data.data?.fields) {
        setFields(response.data.data.fields);
      }
    } catch (error) {
      console.error('Failed to load fields:', error);
    }
  };

  const loadSubmissions = async () => {
    if (!formId) return;

    setIsLoading(true);
    try {
      const response = await submissionApi.getFormSubmissions(formId, {
        page,
        limit,
        search: searchValue || undefined,
        searchField: searchField || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
      });

      if (response.data.success) {
        setSubmissions(response.data.data?.submissions || []);
        setTotal(response.data.data?.pagination?.total || 0);
      }
    } catch (error) {
      console.error('Failed to load submissions:', error);
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSearch = () => {
    setPage(1);
    loadSubmissions();
  };

  const handleReset = () => {
    setSearchField('');
    setSearchValue('');
    setStartDate('');
    setEndDate('');
    setPage(1);
  };

  const getFieldLabel = (fieldId: string) => {
    const field = fields.find((f) => f.id === fieldId);
    return field?.config?.label || fieldId;
  };

  const formatValue = (fieldId: string, value: any) => {
    const field = fields.find((f) => f.id === fieldId);
    if (!field) return String(value);

    if (value === null || value === undefined) return '-';

    if (field.type === 'checkbox' && Array.isArray(value)) {
      return value.join(', ');
    }

    if (field.type === 'file' && typeof value === 'object' && value.fileName) {
      return value.fileName;
    }

    return String(value);
  };

  const toggleSelectAll = () => {
    if (selectedSubmissions.length === submissions.length) {
      setSelectedSubmissions([]);
    } else {
      setSelectedSubmissions(submissions.map((s) => s.id));
    }
  };

  const toggleSelect = (submissionId: string) => {
    setSelectedSubmissions((prev) =>
      prev.includes(submissionId)
        ? prev.filter((id) => id !== submissionId)
        : [...prev, submissionId]
    );
  };

  const handleDeleteSelected = async () => {
    if (selectedSubmissions.length === 0) return;

    if (!confirm(`确定删除 ${selectedSubmissions.length} 条记录吗？`)) {
      return;
    }

    try {
      const response = await submissionApi.deleteSubmissions(formId!, selectedSubmissions);
      if (response.data.success) {
        toast.success('删除成功');
        setSelectedSubmissions([]);
        loadSubmissions();
      }
    } catch (error) {
      console.error('Delete failed:', error);
      toast.error('删除失败');
    }
  };

  const handleDeleteSingle = async (submissionId: string) => {
    if (!confirm('确定删除这条记录吗？')) return;

    try {
      const response = await submissionApi.deleteSubmission(submissionId);
      if (response.data.success) {
        toast.success('删除成功');
        loadSubmissions();
      }
    } catch (error) {
      console.error('Delete failed:', error);
      toast.error('删除失败');
    }
  };

  const handleExport = async (format: 'csv' | 'excel') => {
    if (!formId) return;

    setIsExporting(true);
    try {
      const response =
        format === 'csv'
          ? await exportApi.exportToCSV(formId)
          : await exportApi.exportToExcel(formId);

      const blob = new Blob([response.data], {
        type:
          format === 'csv'
            ? 'text/csv;charset=utf-8'
            : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `submissions.${format}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      toast.success(`导出 ${format.toUpperCase()} 成功`);
    } catch (error) {
      console.error('Export failed:', error);
      toast.error('导出失败');
    } finally {
      setIsExporting(false);
    }
  };

  const totalPages = Math.ceil(total / limit);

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

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/')}
                className="text-gray-500 hover:text-gray-700"
              >
                ← 返回
              </button>
              <h1 className="text-xl font-bold text-gray-900">提交数据管理</h1>
            </div>
            <div className="flex items-center space-x-2">
              <button
                onClick={() => handleExport('csv')}
                disabled={isExporting}
                className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
              >
                导出 CSV
              </button>
              <button
                onClick={() => handleExport('excel')}
                disabled={isExporting}
                className="inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50 disabled:opacity-50"
              >
                导出 Excel
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 sm:px-0">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4 mb-6">
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4 items-end">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  搜索字段
                </label>
                <select
                  value={searchField}
                  onChange={(e) => setSearchField(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                >
                  <option value="">选择字段</option>
                  {fields.map((field) => (
                    <option key={field.id} value={field.id}>
                      {field.config.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  搜索值
                </label>
                <input
                  type="text"
                  value={searchValue}
                  onChange={(e) => setSearchValue(e.target.value)}
                  placeholder="输入搜索内容"
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  开始日期
                </label>
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  结束日期
                </label>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                />
              </div>

              <div className="flex space-x-2">
                <button
                  onClick={handleSearch}
                  className="flex-1 px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                >
                  搜索
                </button>
                <button
                  onClick={handleReset}
                  className="flex-1 px-4 py-2 border border-gray-300 text-sm font-medium rounded-md text-gray-700 bg-white hover:bg-gray-50"
                >
                  重置
                </button>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            {submissions.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-4xl mb-4">📊</div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">
                  暂无提交数据
                </h3>
                <p className="text-gray-500">该表单还没有收到提交</p>
              </div>
            ) : (
              <>
                <div className="p-4 border-b border-gray-200 flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    <label className="flex items-center">
                      <input
                        type="checkbox"
                        checked={selectedSubmissions.length === submissions.length && submissions.length > 0}
                        onChange={toggleSelectAll}
                        className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                      />
                      <span className="ml-2 text-sm text-gray-600">
                        已选择 {selectedSubmissions.length} 条
                      </span>
                    </label>
                    {selectedSubmissions.length > 0 && (
                      <button
                        onClick={handleDeleteSelected}
                        className="px-3 py-1 text-sm text-red-600 hover:text-red-800"
                      >
                        删除选中
                      </button>
                    )}
                  </div>
                  <span className="text-sm text-gray-500">
                    共 {total} 条记录
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="w-10 px-4 py-3"></th>
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          提交时间
                        </th>
                        {fields.map((field) => (
                          <th
                            key={field.id}
                            className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider"
                          >
                            {field.config.label}
                          </th>
                        ))}
                        <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                          操作
                        </th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-200">
                      {submissions.map((submission) => (
                        <tr key={submission.id} className="hover:bg-gray-50">
                          <td className="px-4 py-3">
                            <input
                              type="checkbox"
                              checked={selectedSubmissions.includes(submission.id)}
                              onChange={() => toggleSelect(submission.id)}
                              className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300 rounded"
                            />
                          </td>
                          <td className="px-4 py-3 text-sm text-gray-900">
                            {dayjs(submission.createdAt).format('YYYY-MM-DD HH:mm:ss')}
                          </td>
                          {fields.map((field) => (
                            <td key={field.id} className="px-4 py-3 text-sm text-gray-600 truncate max-w-xs">
                              {formatValue(field.id, submission.data[field.id])}
                            </td>
                          ))}
                          <td className="px-4 py-3 text-sm">
                            <div className="flex space-x-2">
                              <Link
                                to={`/submissions/${submission.id}`}
                                className="text-blue-600 hover:text-blue-800"
                              >
                                详情
                              </Link>
                              <button
                                onClick={() => handleDeleteSingle(submission.id)}
                                className="text-red-600 hover:text-red-800"
                              >
                                删除
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="px-4 py-3 border-t border-gray-200 flex items-center justify-between">
                    <div className="text-sm text-gray-500">
                      第 {page} 页，共 {totalPages} 页
                    </div>
                    <div className="flex space-x-2">
                      <button
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                      >
                        上一页
                      </button>
                      <button
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        disabled={page === totalPages}
                        className="px-3 py-1 border border-gray-300 rounded text-sm disabled:opacity-50 hover:bg-gray-50"
                      >
                        下一页
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

export default DataManagementPage;
