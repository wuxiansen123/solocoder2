import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { submissionApi } from '../services/api';
import type { PublishedForm, FormFieldConfig } from '../types';
import toast from 'react-hot-toast';

interface PublicFormPageProps {}

interface FormErrors {
  [fieldId: string]: string[];
}

const PublicFormPage: React.FC<PublicFormPageProps> = () => {
  const { formId } = useParams<{ formId: string }>();
  const [form, setForm] = useState<PublishedForm | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<FormErrors>({});
  const [fileInputs, setFileInputs] = useState<Record<string, File>>({});
  const [thankYouMessage, setThankYouMessage] = useState('');
  const [redirectUrl, setRedirectUrl] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadForm();
  }, [formId]);

  const loadForm = async () => {
    if (!formId) return;

    setIsLoading(true);
    try {
      const response = await submissionApi.getPublishedForm(formId);
      if (response.data.success && response.data.data?.form) {
        const formData = response.data.data.form;
        setForm(formData);

        const initialData: Record<string, any> = {};
        formData.fields.forEach((field) => {
          if (field.type === 'checkbox') {
            initialData[field.id] = [];
          } else {
            initialData[field.id] = '';
          }
        });
        setFormData(initialData);
      }
    } catch (error) {
      console.error('Failed to load form:', error);
      toast.error('加载表单失败');
    } finally {
      setIsLoading(false);
    }
  };

  const validateField = (field: { id: string; type: string; config: FormFieldConfig }, value: any): string[] => {
    const { type, config } = field;
    const fieldErrors: string[] = [];

    if (config.required) {
      const isEmpty =
        value === undefined ||
        value === null ||
        value === '' ||
        (Array.isArray(value) && value.length === 0);

      if (isEmpty) {
        fieldErrors.push(`${config.label} 是必填项`);
        return fieldErrors;
      }
    }

    if (value === undefined || value === null || value === '') {
      return fieldErrors;
    }

    switch (type) {
      case 'text':
      case 'textarea':
        if (typeof value !== 'string') {
          fieldErrors.push(`${config.label} 必须是字符串`);
        } else {
          if (config.minLength && value.length < config.minLength) {
            fieldErrors.push(`${config.label} 至少需要 ${config.minLength} 个字符`);
          }
          if (config.maxLength && value.length > config.maxLength) {
            fieldErrors.push(`${config.label} 最多 ${config.maxLength} 个字符`);
          }
          if (config.pattern && !new RegExp(config.pattern).test(value)) {
            fieldErrors.push(config.patternMessage || `${config.label} 格式不正确`);
          }
        }
        break;

      case 'email':
        if (typeof value !== 'string') {
          fieldErrors.push(`${config.label} 必须是字符串`);
        } else {
          const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
          if (!emailRegex.test(value)) {
            fieldErrors.push(`${config.label} 必须是有效的邮箱地址`);
          }
        }
        break;

      case 'number':
        const numValue = Number(value);
        if (isNaN(numValue)) {
          fieldErrors.push(`${config.label} 必须是有效的数字`);
        } else {
          if (config.min !== undefined && config.min !== null && numValue < config.min) {
            fieldErrors.push(`${config.label} 必须大于等于 ${config.min}`);
          }
          if (config.max !== undefined && config.max !== null && numValue > config.max) {
            fieldErrors.push(`${config.label} 必须小于等于 ${config.max}`);
          }
        }
        break;

      case 'date':
        const dateValue = new Date(value);
        if (isNaN(dateValue.getTime())) {
          fieldErrors.push(`${config.label} 必须是有效的日期`);
        }
        break;
    }

    return fieldErrors;
  };

  const validateForm = (): boolean => {
    if (!form) return false;

    const newErrors: FormErrors = {};
    let hasErrors = false;

    form.fields.forEach((field) => {
      const value = formData[field.id];
      const fieldErrors = validateField(field, value);

      if (field.type === 'file' && field.config.required && !fileInputs[field.id]) {
        fieldErrors.push(`${field.config.label} 是必填项`);
      }

      if (fieldErrors.length > 0) {
        newErrors[field.id] = fieldErrors;
        hasErrors = true;
      }
    });

    setErrors(newErrors);
    return !hasErrors;
  };

  const handleInputChange = (fieldId: string, value: any) => {
    setFormData((prev) => ({ ...prev, [fieldId]: value }));

    if (errors[fieldId]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[fieldId];
        return newErrors;
      });
    }
  };

  const handleFileChange = (fieldId: string, file: File | null) => {
    if (file) {
      setFileInputs((prev) => ({ ...prev, [fieldId]: file }));
      if (errors[fieldId]) {
        setErrors((prev) => {
          const newErrors = { ...prev };
          delete newErrors[fieldId];
          return newErrors;
        });
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form) return;

    if (!validateForm()) {
      toast.error('请检查表单中的错误');
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await submissionApi.submitForm(
        formId!,
        formData,
        Object.keys(fileInputs).length > 0 ? fileInputs : undefined
      );

      if (response.data.success) {
        setIsSubmitted(true);
        if (response.data.data?.thankYouMessage) {
          setThankYouMessage(response.data.data.thankYouMessage);
        }
        if (response.data.data?.redirectUrl) {
          setRedirectUrl(response.data.data.redirectUrl);
          setTimeout(() => {
            window.location.href = response.data.data!.redirectUrl!;
          }, 2000);
        }
      }
    } catch (error: any) {
      console.error('Submit error:', error);
      if (error.response?.data?.error) {
        toast.error(error.response.data.error);
      } else {
        toast.error('提交失败，请稍后重试');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderField = (field: { id: string; type: string; config: FormFieldConfig }) => {
    const { id, type, config } = field;
    const value = formData[id];
    const fieldErrors = errors[id] || [];
    const hasError = fieldErrors.length > 0;

    const baseInputClass = `block w-full px-3 py-2 border rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-offset-2 ${
      hasError
        ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
        : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
    }`;

    switch (type) {
      case 'text':
        return (
          <input
            type="text"
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            placeholder={config.placeholder}
            className={baseInputClass}
            maxLength={config.maxLength}
          />
        );

      case 'textarea':
        return (
          <textarea
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            placeholder={config.placeholder}
            rows={config.rows || 4}
            className={baseInputClass}
            maxLength={config.maxLength}
          />
        );

      case 'radio':
        return (
          <div className="space-y-2">
            {config.options?.map((option, index) => (
              <label key={index} className="flex items-center cursor-pointer">
                <input
                  type="radio"
                  name={id}
                  value={option.value}
                  checked={value === option.value}
                  onChange={(e) => handleInputChange(id, e.target.value)}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">{option.label}</span>
              </label>
            ))}
          </div>
        );

      case 'checkbox':
        return (
          <div className="space-y-2">
            {config.options?.map((option, index) => (
              <label key={index} className="flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  value={option.value}
                  checked={(value || []).includes(option.value)}
                  onChange={(e) => {
                    const current = value || [];
                    if (e.target.checked) {
                      handleInputChange(id, [...current, option.value]);
                    } else {
                      handleInputChange(id, current.filter((v: string) => v !== option.value));
                    }
                  }}
                  className="h-4 w-4 text-blue-600 focus:ring-blue-500 rounded border-gray-300"
                />
                <span className="ml-2 text-sm text-gray-700">{option.label}</span>
              </label>
            ))}
          </div>
        );

      case 'select':
        return (
          <select
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            className={baseInputClass}
          >
            <option value="" disabled>
              {config.placeholder || '请选择'}
            </option>
            {config.options?.map((option, index) => (
              <option key={index} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        );

      case 'date':
        return (
          <input
            type="date"
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            className={baseInputClass}
            min={config.minDate}
            max={config.maxDate}
          />
        );

      case 'number':
        return (
          <input
            type="number"
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            placeholder={config.placeholder}
            className={baseInputClass}
            min={config.min}
            max={config.max}
            step={config.step}
          />
        );

      case 'email':
        return (
          <input
            type="email"
            id={id}
            value={value || ''}
            onChange={(e) => handleInputChange(id, e.target.value)}
            placeholder={config.placeholder}
            className={baseInputClass}
          />
        );

      case 'file':
        return (
          <input
            type="file"
            id={id}
            onChange={(e) => handleFileChange(id, e.target.files?.[0] || null)}
            className={`block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-sm file:font-medium file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 ${
              hasError ? 'border border-red-300 rounded-md' : ''
            }`}
            multiple={config.multiple}
            accept={config.allowedTypes?.join(',')}
          />
        );

      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">加载表单中...</p>
        </div>
      </div>
    );
  }

  if (!form) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="text-4xl mb-4">📝</div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">表单不存在</h2>
          <p className="text-gray-500">该表单可能已被删除或未发布</p>
        </div>
      </div>
    );
  }

  if (isSubmitted) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4 sm:px-6 lg:px-8">
        <div className="max-w-md w-full space-y-8 text-center">
          <div className="text-6xl">✅</div>
          <h2 className="text-3xl font-extrabold text-gray-900">
            提交成功！
          </h2>
          {thankYouMessage && (
            <p className="text-lg text-gray-600">{thankYouMessage}</p>
          )}
          {redirectUrl && (
            <p className="text-sm text-gray-500">
              正在跳转到: {redirectUrl}
            </p>
          )}
        </div>
      </div>
    );
  }

  const themeStyles: React.CSSProperties = {
    '--form-primary-color': form.themeConfig?.primaryColor || '#2563eb',
    '--form-bg-color': form.themeConfig?.backgroundColor || '#ffffff',
    '--form-text-color': form.themeConfig?.textColor || '#1f2937',
  } as React.CSSProperties;

  return (
    <div
      className="min-h-screen bg-gray-50 py-12 px-4 sm:px-6 lg:px-8"
      style={themeStyles}
    >
      <div className="max-w-2xl mx-auto">
        <div
          className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden"
          style={{ backgroundColor: form.themeConfig?.backgroundColor || '#ffffff' }}
        >
          <div className="px-6 py-8 sm:px-10">
            <div className="text-center mb-8">
              <h1
                className="text-3xl font-extrabold text-gray-900"
                style={{ color: form.themeConfig?.textColor || '#1f2937' }}
              >
                {form.title}
              </h1>
              {form.description && (
                <p className="mt-3 text-lg text-gray-600">{form.description}</p>
              )}
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
              {form.fields.map((field) => (
                <div key={field.id} className="space-y-1">
                  <label
                    htmlFor={field.id}
                    className="block text-sm font-medium text-gray-700"
                  >
                    {field.config.label}
                    {field.config.required && (
                      <span className="text-red-500 ml-1">*</span>
                    )}
                  </label>
                  {renderField(field)}
                  {errors[field.id] && (
                    <p className="mt-1 text-sm text-red-600">
                      {errors[field.id].join(', ')}
                    </p>
                  )}
                </div>
              ))}

              <div className="pt-4">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex justify-center py-3 px-4 border border-transparent rounded-lg shadow-sm text-base font-medium text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
                  style={{ backgroundColor: form.themeConfig?.primaryColor || '#2563eb' }}
                >
                  {isSubmitting ? '提交中...' : '提交'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublicFormPage;
